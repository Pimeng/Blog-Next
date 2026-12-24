import { dnsPrefetchOrigins, prewarmExternalUrl } from "./external";
import {
	isPagePreloaded,
	preloadedAssets,
	preloadedPages,
	preloadPage,
	preloadPages,
} from "./internal";
import {
	canAutoPreload,
	canIntentPreload,
	HOT_ROUTES,
	normalizeInternalUrl,
	scheduleIdle,
} from "./network";

const MAX_AUTO_VISIBLE_POSTS = 4;

let initialized = false;
let currentObserver: IntersectionObserver | null = null;
let hotTimerId: number | null = null;

function observeVisibleLinks(): void {
	if (currentObserver) {
		currentObserver.disconnect();
		currentObserver = null;
	}

	if (!canAutoPreload() || typeof IntersectionObserver === "undefined") {
		return;
	}

	const targets: HTMLAnchorElement[] = [];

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

	document
		.querySelectorAll<HTMLAnchorElement>('nav[aria-label="上下篇导航"] a[href]')
		.forEach((link) => {
			targets.push(link);
		});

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

	targets.forEach((link) => {
		currentObserver?.observe(link);
	});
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
			if (!href || !canIntentPreload()) return;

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
			if (href && canIntentPreload()) {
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
			scheduleHotRoutes();
		});
		window.addEventListener("tea:preferences-change", () => {
			observeVisibleLinks();
			scheduleHotRoutes();
		});
	}

	observeVisibleLinks();
	scheduleHotRoutes();
}
