import {
	canAutoPreload,
	canIntentPreload,
	isCurrentPage,
	normalizeInternalUrl,
	scheduleIdle,
} from "./network";
import type { PreloadOptions } from "./types";

const MAX_CONCURRENCY = 2;

export const preloadedPages: Set<string> = new Set<string>();
export const preloadedAssets: Set<string> = new Set<string>();
const inflightPages = new Map<string, Promise<boolean>>();

interface QueueTask {
	url: string;
	options: PreloadOptions;
	resolve: (ok: boolean) => void;
}

const queue: QueueTask[] = [];
let activeCount = 0;

function injectAssetHint(
	href: string,
	kind: "module" | "style" | "script" | "image",
): void {
	if (!href || href.startsWith("data:") || href.startsWith("blob:")) return;

	let resolved: string;
	try {
		resolved = new URL(href, window.location.origin).href;
	} catch {
		return;
	}

	const key = `${kind}:${resolved}`;
	if (preloadedAssets.has(key)) return;
	preloadedAssets.add(key);

	const link = document.createElement("link");
	if (kind === "module") {
		link.rel = "modulepreload";
	} else {
		link.rel = "prefetch";
		link.as = kind;
	}
	link.href = resolved;
	link.dataset.teaPreloaded = "1";
	document.head.appendChild(link);
}

function warmAssetsFromHtml(html: string, options: PreloadOptions): void {
	const doc = new DOMParser().parseFromString(html, "text/html");

	doc
		.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')
		.forEach((el) => {
			const href = el.getAttribute("href");
			if (href) injectAssetHint(href, "style");
		});

	doc
		.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')
		.forEach((el) => {
			const src = el.getAttribute("src");
			if (src) injectAssetHint(src, "module");
		});
	doc
		.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"][href]')
		.forEach((el) => {
			const href = el.getAttribute("href");
			if (href) injectAssetHint(href, "module");
		});

	doc.querySelectorAll("astro-island").forEach((island) => {
		const componentUrl = island.getAttribute("component-url");
		const rendererUrl = island.getAttribute("renderer-url");
		if (componentUrl) injectAssetHint(componentUrl, "module");
		if (rendererUrl) injectAssetHint(rendererUrl, "module");
	});

	if (options.includeImages) {
		const maxImages = options.maxImages ?? 3;
		let count = 0;
		const scope = doc.querySelector("main") || doc.body;
		scope?.querySelectorAll<HTMLImageElement>("img[src]").forEach((img) => {
			if (count >= maxImages) return;
			const src = img.getAttribute("src");
			if (!src || src.startsWith("data:")) return;
			injectAssetHint(src, "image");
			count += 1;
		});
	}
}

async function runPreload(
	normalizedUrl: string,
	options: PreloadOptions,
): Promise<boolean> {
	try {
		const response = await fetch(normalizedUrl, {
			credentials: "same-origin",
			headers: { Accept: "text/html" },
		});
		if (!response.ok) return false;
		const contentType = response.headers.get("content-type") || "";
		if (!contentType.includes("text/html")) return false;

		const html = await response.text();
		preloadedPages.add(normalizedUrl);
		warmAssetsFromHtml(html, options);
		return true;
	} catch {
		return false;
	}
}

function drainQueue(): void {
	while (activeCount < MAX_CONCURRENCY && queue.length > 0) {
		const task = queue.shift();
		if (!task) break;
		activeCount += 1;
		runPreload(task.url, task.options)
			.then((ok) => task.resolve(ok))
			.finally(() => {
				activeCount -= 1;
				inflightPages.delete(task.url);
				drainQueue();
			});
	}
}

export function isPagePreloaded(rawUrl: string): boolean {
	const normalized = normalizeInternalUrl(rawUrl);
	return normalized ? preloadedPages.has(normalized) : false;
}

export function preloadPage(
	rawUrl: string,
	options: PreloadOptions = {},
): Promise<boolean> {
	const normalized = normalizeInternalUrl(rawUrl);
	if (!normalized) return Promise.resolve(false);
	if (isCurrentPage(normalized)) return Promise.resolve(true);
	if (preloadedPages.has(normalized)) return Promise.resolve(true);
	if (
		!options.force &&
		!(options.immediate ? canIntentPreload() : canAutoPreload())
	) {
		return Promise.resolve(false);
	}

	const inflight = inflightPages.get(normalized);
	if (inflight) return inflight;

	const promise = new Promise<boolean>((resolve) => {
		const enqueue = () => {
			if (preloadedPages.has(normalized)) {
				resolve(true);
				return;
			}
			if (options.immediate) {
				queue.unshift({ url: normalized, options, resolve });
			} else {
				queue.push({ url: normalized, options, resolve });
			}
			drainQueue();
		};

		if (options.immediate) {
			enqueue();
		} else {
			scheduleIdle(enqueue);
		}
	});

	inflightPages.set(normalized, promise);
	return promise;
}

export function preloadPages(
	urls: string[],
	options: PreloadOptions = {},
): void {
	if (!canAutoPreload(options.force)) return;
	for (const url of urls) {
		void preloadPage(url, options);
	}
}
