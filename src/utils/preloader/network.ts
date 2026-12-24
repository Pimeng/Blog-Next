import type { NetworkInformationLike } from "./types";

export const HOT_ROUTES: string[] = [
	"/",
	"/archive/",
	"/friends/",
	"/schedule/",
	"/about/",
];

const SKIP_EXT_RE =
	/\.(?:xml|json|txt|png|jpe?g|gif|webp|avif|svg|ico|pdf|zip|gz|tar|mp3|mp4|webm|woff2?)$/i;

export function canAutoPreload(force = false): boolean {
	if (force) return true;
	if (document.documentElement.dataset.teaPreload !== "smart") return false;
	if (document.documentElement.dataset.teaPerf === "smooth") return false;
	return canPreloadOnNetwork();
}

export function canIntentPreload(): boolean {
	if (document.documentElement.dataset.teaPreload === "off") return false;
	return canPreloadOnNetwork();
}

function canPreloadOnNetwork(): boolean {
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

export function normalizeInternalUrl(rawUrl: string): string | null {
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

export function isCurrentPage(normalizedUrl: string): boolean {
	const currentPath = window.location.pathname.endsWith("/")
		? window.location.pathname
		: `${window.location.pathname}/`;
	return normalizedUrl === `${currentPath}${window.location.search}`;
}

export function scheduleIdle(fn: () => void, timeout = 2000): void {
	if (typeof window.requestIdleCallback === "function") {
		window.requestIdleCallback(() => fn(), { timeout });
	} else {
		window.setTimeout(fn, 120);
	}
}

export function parseExternalUrl(rawUrl: string): URL | null {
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
