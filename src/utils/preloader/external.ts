import { canAutoPreload, parseExternalUrl } from "./network";
import type { ExternalPrewarmOptions } from "./types";

const dnsPrefetchedOrigins = new Set<string>();
const preconnectedOrigins: string[] = [];
const preconnectedLinks = new Map<string, HTMLLinkElement[]>();
const externalSpeculationUrls: string[] = [];
const MAX_PRECONNECTED_ORIGINS = 6;
const MAX_EXTERNAL_SPECULATION_URLS = 4;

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
