export interface PreloadOptions {
	/** Also prefetch key images inside <main> (e.g. cover/avatar) */
	includeImages?: boolean;
	/** Max number of images to prefetch when includeImages is true (default: 3) */
	maxImages?: number;
	/** Bypass Save-Data / slow-network checks */
	force?: boolean;
	/** Skip idle scheduling delay (e.g. for user hover/touch intent) */
	immediate?: boolean;
}

export interface ExternalPrewarmOptions {
	/** Bypass Save-Data / slow-network checks */
	force?: boolean;
	/** Also inject Speculation Rules cross-origin document prefetch when supported (default: true) */
	speculationPrefetch?: boolean;
}

export interface TeaPreloaderAPI {
	preload: (url: string, options?: PreloadOptions) => Promise<boolean>;
	preloadMany: (urls: string[], options?: PreloadOptions) => void;
	isPreloaded: (url: string) => boolean;
	getPreloadedPages: () => string[];
	getPreloadedAssets: () => string[];
	dnsPrefetchOrigins: (urls: string[]) => void;
	prewarmExternalUrl: (url: string, options?: ExternalPrewarmOptions) => void;
}

interface NetworkInformationLike {
	saveData?: boolean;
	effectiveType?: string;
}

const HOT_ROUTES = ["/", "/archive/", "/friends/", "/schedule/", "/about/"];
const SKIP_EXT_RE =
	/\.(?:xml|json|txt|png|jpe?g|gif|webp|avif|svg|ico|pdf|zip|gz|tar|mp3|mp4|webm|woff2?)$/i;
const MAX_CONCURRENCY = 2;
const MAX_AUTO_VISIBLE_POSTS = 4;

const preloadedPages = new Set<string>();
const preloadedAssets = new Set<string>();
const inflightPages = new Map<string, Promise<boolean>>();

const dnsPrefetchedOrigins = new Set<string>();
const preconnectedOrigins: string[] = [];
const preconnectedLinks = new Map<string, HTMLLinkElement[]>();
const externalSpeculationUrls: string[] = [];
const MAX_PRECONNECTED_ORIGINS = 6;
const MAX_EXTERNAL_SPECULATION_URLS = 4;

interface QueueTask {
	url: string;
	options: PreloadOptions;
	resolve: (ok: boolean) => void;
}

const queue: QueueTask[] = [];
let activeCount = 0;
let initialized = false;
let currentObserver: IntersectionObserver | null = null;
let hotTimerId: number | null = null;

function canAutoPreload(force = false): boolean {
	if (force) return true;
	const conn = (
		navigator as Navigator & { connection?: NetworkInformationLike }
	).connection;
	if (!conn) return true;
	if (conn.saveData) return false;
	if (conn.effectiveType === "slow-2g" || conn.effectiveType === "2g") {
		return false;
	}
	return true;
}

function normalizeInternalUrl(rawUrl: string): string | null {
	if (!rawUrl) return null;
	const trimmed = rawUrl.trim();
	if (
		!trimmed ||
		trimmed.startsWith("#") ||
		trimmed.startsWith("mailto:") ||
		trimmed.startsWith("tel:") ||
		trimmed.startsWith("javascript:")
	) {
		return null;
	}

	let parsed: URL;
	try {
		parsed = new URL(trimmed, window.location.origin);
	} catch {
		return null;
	}

	if (parsed.origin !== window.location.origin) return null;
	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
	if (SKIP_EXT_RE.test(parsed.pathname)) return null;
	if (
		parsed.pathname.startsWith("/api/") ||
		parsed.pathname.startsWith("/_astro/") ||
		parsed.pathname.startsWith("/pagefind/")
	) {
		return null;
	}

	// Canonicalize trailing slash to avoid duplicate cache keys
	const pathname = parsed.pathname.endsWith("/")
		? parsed.pathname
		: `${parsed.pathname}/`;
	return `${pathname}${parsed.search}`;
}

function isCurrentPage(normalizedUrl: string): boolean {
	const currentPath = window.location.pathname.endsWith("/")
		? window.location.pathname
		: `${window.location.pathname}/`;
	return normalizedUrl === `${currentPath}${window.location.search}`;
}

function scheduleIdle(fn: () => void, timeout = 2000): void {
	if (typeof window.requestIdleCallback === "function") {
		window.requestIdleCallback(() => fn(), { timeout });
	} else {
		window.setTimeout(fn, 120);
	}
}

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

	// 1. Stylesheets
	doc
		.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')
		.forEach((el) => {
			const href = el.getAttribute("href");
			if (href) injectAssetHint(href, "style");
		});

	// 2. Module scripts & existing modulepreload links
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

	// 3. Astro island bundles (e.g. Svelte interactive components)
	doc.querySelectorAll("astro-island").forEach((island) => {
		const componentUrl = island.getAttribute("component-url");
		const rendererUrl = island.getAttribute("renderer-url");
		if (componentUrl) injectAssetHint(componentUrl, "module");
		if (rendererUrl) injectAssetHint(rendererUrl, "module");
	});

	// 4. Optional key images inside <main>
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
	if (!canAutoPreload(options.force)) return Promise.resolve(false);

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

function parseExternalUrl(rawUrl: string): URL | null {
	if (!rawUrl) return null;
	const trimmed = rawUrl.trim();
	if (!trimmed) return null;
	const withProtocol = trimmed.startsWith("//")
		? `https:${trimmed}`
		: /^https?:\/\//i.test(trimmed)
			? trimmed
			: `https://${trimmed}`;

	try {
		const parsed = new URL(withProtocol);
		if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
			return null;
		}
		if (parsed.origin === window.location.origin) return null;
		return parsed;
	} catch {
		return null;
	}
}

function ensureDnsPrefetch(origin: string): void {
	if (dnsPrefetchedOrigins.has(origin)) return;
	if (
		document.head.querySelector(
			`link[rel="dns-prefetch"][href="${CSS.escape(origin)}"]`,
		)
	) {
		dnsPrefetchedOrigins.add(origin);
		return;
	}

	dnsPrefetchedOrigins.add(origin);
	const link = document.createElement("link");
	link.rel = "dns-prefetch";
	link.href = origin;
	link.dataset.teaPreloaded = "1";
	document.head.appendChild(link);
}

/**
 * Batch-inject `<link rel="dns-prefetch">` for external origins (very lightweight).
 */
export function dnsPrefetchOrigins(urls: string[]): void {
	if (typeof document === "undefined") return;
	for (const raw of urls) {
		const parsed = parseExternalUrl(raw);
		if (parsed) ensureDnsPrefetch(parsed.origin);
	}
}

function ensurePreconnect(origin: string): void {
	const existingIdx = preconnectedOrigins.indexOf(origin);
	if (existingIdx !== -1) {
		// Refresh LRU recency
		preconnectedOrigins.splice(existingIdx, 1);
		preconnectedOrigins.push(origin);
		return;
	}

	while (preconnectedOrigins.length >= MAX_PRECONNECTED_ORIGINS) {
		const oldest = preconnectedOrigins.shift();
		if (oldest) {
			preconnectedLinks.get(oldest)?.forEach((el) => el.remove());
			preconnectedLinks.delete(oldest);
		}
	}

	const plain = document.createElement("link");
	plain.rel = "preconnect";
	plain.href = origin;
	plain.dataset.teaPreloaded = "1";

	const cors = document.createElement("link");
	cors.rel = "preconnect";
	cors.href = origin;
	cors.crossOrigin = "anonymous";
	cors.dataset.teaPreloaded = "1";

	document.head.appendChild(plain);
	document.head.appendChild(cors);
	preconnectedOrigins.push(origin);
	preconnectedLinks.set(origin, [plain, cors]);
}

function injectExternalSpeculationPrefetch(href: string): void {
	const supportsSpeculation =
		typeof HTMLScriptElement !== "undefined" &&
		typeof HTMLScriptElement.supports === "function" &&
		HTMLScriptElement.supports("speculationrules");
	if (!supportsSpeculation) return;

	const existingIdx = externalSpeculationUrls.indexOf(href);
	if (existingIdx !== -1) {
		externalSpeculationUrls.splice(existingIdx, 1);
	}
	externalSpeculationUrls.push(href);
	while (externalSpeculationUrls.length > MAX_EXTERNAL_SPECULATION_URLS) {
		externalSpeculationUrls.shift();
	}

	// Replace the previous speculationrules script so Chromium re-evaluates the updated list
	document
		.querySelector('script[type="speculationrules"][data-tea-external-prefetch]')
		?.remove();

	const script = document.createElement("script");
	script.type = "speculationrules";
	script.dataset.teaExternalPrefetch = "1";
	script.textContent = JSON.stringify({
		prefetch: [
			{
				source: "list",
				urls: [...externalSpeculationUrls],
				eagerness: "immediate",
			},
		],
	});
	document.head.appendChild(script);
}

/**
 * Prewarm an external URL when the user shows clear intent (e.g. opening a friend's card):
 * 1) `dns-prefetch` + `preconnect` (DNS + TCP + TLS handshake across all browsers)
 * 2) Speculation Rules cross-origin document `prefetch` (Chromium 109+)
 */
export function prewarmExternalUrl(
	rawUrl: string,
	options: ExternalPrewarmOptions = {},
): void {
	if (typeof document === "undefined") return;
	const parsed = parseExternalUrl(rawUrl);
	if (!parsed) return;

	ensureDnsPrefetch(parsed.origin);
	if (!canAutoPreload(options.force)) return;

	ensurePreconnect(parsed.origin);
	if (options.speculationPrefetch !== false) {
		injectExternalSpeculationPrefetch(parsed.href);
	}
}

function observeVisibleLinks(): void {
	if (currentObserver) {
		currentObserver.disconnect();
		currentObserver = null;
	}

	if (!canAutoPreload() || typeof IntersectionObserver === "undefined") {
		return;
	}

	const targets: HTMLAnchorElement[] = [];

	// 1. Homepage: visible post cards (first batch)
	const postCards = document.querySelectorAll<HTMLElement>(
		"[data-post-card]:not(.hidden)",
	);
	let postCount = 0;
	postCards.forEach((card) => {
		if (postCount >= MAX_AUTO_VISIBLE_POSTS) return;
		const link = card.querySelector<HTMLAnchorElement>('a[href^="/posts/"]');
		if (link) {
			targets.push(link);
			postCount += 1;
		}
	});

	// 2. Post page: prev/next navigation links
	document
		.querySelectorAll<HTMLAnchorElement>('nav[aria-label="上下篇导航"] a[href]')
		.forEach((link) => {
			targets.push(link);
		});

	// 3. Explicit opt-in links via data-tea-preload
	document
		.querySelectorAll<HTMLAnchorElement>("a[data-tea-preload][href]")
		.forEach((link) => {
			targets.push(link);
		});

	if (targets.length === 0) return;

	currentObserver = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				const link = entry.target as HTMLAnchorElement;
				currentObserver?.unobserve(link);
				const href = link.getAttribute("href");
				if (href) {
					void preloadPage(href);
				}
			}
		},
		{ rootMargin: "120px 0px" },
	);

	targets.forEach((link) => currentObserver?.observe(link));
}

function scheduleHotRoutes(): void {
	if (hotTimerId !== null) {
		window.clearTimeout(hotTimerId);
		hotTimerId = null;
	}

	if (!canAutoPreload()) return;

	hotTimerId = window.setTimeout(() => {
		hotTimerId = null;
		scheduleIdle(() => {
			preloadPages(HOT_ROUTES);
		}, 3000);
	}, 1200);
}

function bindIntentListeners(): void {
	let hoverTimer: number | null = null;

	const findLink = (target: EventTarget | null): HTMLAnchorElement | null => {
		if (!(target instanceof Element)) return null;
		const anchor = target.closest<HTMLAnchorElement>("a[href]");
		if (!anchor) return null;
		if (anchor.target === "_blank" || anchor.hasAttribute("download")) {
			return null;
		}
		return anchor;
	};

	document.addEventListener(
		"pointerover",
		(event) => {
			if (event.pointerType === "touch") return;
			const anchor = findLink(event.target);
			if (!anchor) return;
			const href = anchor.getAttribute("href");
			if (!href) return;

			if (hoverTimer !== null) window.clearTimeout(hoverTimer);
			hoverTimer = window.setTimeout(() => {
				hoverTimer = null;
				void preloadPage(href, { immediate: true });
			}, 65);
		},
		{ passive: true },
	);

	document.addEventListener(
		"pointerout",
		(event) => {
			if (hoverTimer !== null && findLink(event.target)) {
				window.clearTimeout(hoverTimer);
				hoverTimer = null;
			}
		},
		{ passive: true },
	);

	document.addEventListener(
		"touchstart",
		(event) => {
			const anchor = findLink(event.target);
			if (!anchor) return;
			const href = anchor.getAttribute("href");
			if (href) {
				void preloadPage(href, { immediate: true });
			}
		},
		{ passive: true },
	);
}

export function initHotPagePreloader(): void {
	if (!window.__teaPreloader) {
		window.__teaPreloader = {
			preload: preloadPage,
			preloadMany: preloadPages,
			isPreloaded: isPagePreloaded,
			getPreloadedPages: () => Array.from(preloadedPages),
			getPreloadedAssets: () => Array.from(preloadedAssets),
			dnsPrefetchOrigins,
			prewarmExternalUrl,
		};
	}

	// Mark current page as already loaded
	const current = normalizeInternalUrl(
		`${window.location.pathname}${window.location.search}`,
	);
	if (current) preloadedPages.add(current);

	if (!initialized) {
		initialized = true;
		bindIntentListeners();
		document.addEventListener("astro:before-swap", () => {
			if (currentObserver) {
				currentObserver.disconnect();
				currentObserver = null;
			}
		});
		document.addEventListener("astro:page-load", () => {
			const now = normalizeInternalUrl(
				`${window.location.pathname}${window.location.search}`,
			);
			if (now) preloadedPages.add(now);
			observeVisibleLinks();
		});
	}

	observeVisibleLinks();
	scheduleHotRoutes();
}
