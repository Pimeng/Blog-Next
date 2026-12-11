export interface TtmlWord {
	text: string;
	startTime: number;
	endTime: number;
	trailingSpace: boolean;
}

export interface TtmlBgVocal {
	startTime: number;
	endTime: number;
	words: TtmlWord[];
	text: string;
	translation: string;
	roman: string;
}

export interface TtmlLine {
	id: string;
	startTime: number;
	endTime: number;
	words: TtmlWord[];
	text: string;
	translation: string;
	roman: string;
	isDuet: boolean;
	bg?: TtmlBgVocal;
}

const AMLL_MIRRORS = [
	(id: string) =>
		`https://cdn.jsdelivr.net/gh/amll-dev/amll-ttml-db@main/ncm-lyrics/${id}.ttml`,
	(id: string) =>
		`https://fastly.jsdelivr.net/gh/amll-dev/amll-ttml-db@main/ncm-lyrics/${id}.ttml`,
	(id: string) =>
		`https://raw.githubusercontent.com/amll-dev/amll-ttml-db/main/ncm-lyrics/${id}.ttml`,
];

const ttmlCache = new Map<string, TtmlLine[] | null>();

export function parseTtmlTimestamp(raw: string | null | undefined): number {
	if (!raw) return 0;
	const s = raw.trim();
	if (!s) return 0;

	if (s.endsWith("ms")) {
		const n = Number.parseFloat(s.slice(0, -2));
		return Number.isFinite(n) ? n / 1000 : 0;
	}
	if (s.endsWith("s")) {
		const n = Number.parseFloat(s.slice(0, -1));
		return Number.isFinite(n) ? n : 0;
	}

	const parts = s.split(":");
	if (parts.length === 3) {
		const h = Number.parseFloat(parts[0]) || 0;
		const m = Number.parseFloat(parts[1]) || 0;
		const sec = Number.parseFloat(parts[2]) || 0;
		return h * 3600 + m * 60 + sec;
	}
	if (parts.length === 2) {
		const m = Number.parseFloat(parts[0]) || 0;
		const sec = Number.parseFloat(parts[1]) || 0;
		return m * 60 + sec;
	}
	const sec = Number.parseFloat(s);
	return Number.isFinite(sec) ? sec : 0;
}

function getAttr(el: Element, localName: string): string | null {
	return (
		el.getAttribute(localName) ??
		el.getAttribute(`ttm:${localName}`) ??
		el.getAttribute(`itunes:${localName}`) ??
		el.getAttribute(`xml:${localName}`)
	);
}

function extractSpanWords(container: Element): {
	words: TtmlWord[];
	text: string;
	translation: string;
	roman: string;
	bg?: TtmlBgVocal;
} {
	const words: TtmlWord[] = [];
	const plainParts: string[] = [];
	let translation = "";
	let roman = "";
	let bg: TtmlBgVocal | undefined;

	const childNodes = Array.from(container.childNodes);
	for (let i = 0; i < childNodes.length; i++) {
		const node = childNodes[i];

		if (node.nodeType === Node.TEXT_NODE) {
			const val = node.nodeValue || "";
			if (/\s/.test(val) && words.length > 0) {
				words[words.length - 1].trailingSpace = true;
			}
			const trimmed = val.trim();
			if (trimmed) {
				plainParts.push(trimmed);
			}
			continue;
		}

		if (node.nodeType !== Node.ELEMENT_NODE) continue;
		const el = node as Element;
		if (el.localName.toLowerCase() !== "span") continue;

		const role = (getAttr(el, "role") || "").toLowerCase();
		if (role === "x-translation") {
			const t = (el.textContent || "").trim();
			if (t) translation = translation ? `${translation} ${t}` : t;
			continue;
		}
		if (role === "x-roman") {
			const r = (el.textContent || "").trim();
			if (r) roman = roman ? `${roman} ${r}` : r;
			continue;
		}
		if (role === "x-bg") {
			const bgParsed = extractSpanWords(el);
			const bgBegin = parseTtmlTimestamp(el.getAttribute("begin"));
			const bgEnd = parseTtmlTimestamp(el.getAttribute("end"));
			const bgText = bgParsed.text
				.replace(/^\s*[（(]\s*|\s*[）)]\s*$/g, "")
				.trim();
			if (bgText || bgParsed.words.length > 0) {
				bg = {
					startTime: bgBegin || (bgParsed.words[0]?.startTime ?? 0),
					endTime:
						bgEnd ||
						(bgParsed.words[bgParsed.words.length - 1]?.endTime ?? bgBegin),
					words: bgParsed.words,
					text: bgText,
					translation: bgParsed.translation,
					roman: bgParsed.roman,
				};
			}
			continue;
		}

		const beginAttr = el.getAttribute("begin");
		const endAttr = el.getAttribute("end");
		const rawText = el.textContent || "";
		if (beginAttr !== null && rawText.length > 0) {
			const startTime = parseTtmlTimestamp(beginAttr);
			const endTime =
				endAttr !== null ? parseTtmlTimestamp(endAttr) : startTime + 0.3;
			const trailingSpace = /\s$/.test(rawText);
			const cleanText = rawText.replace(/^\s+|\s+$/g, "");
			if (cleanText) {
				words.push({
					text: cleanText,
					startTime,
					endTime: Math.max(endTime, startTime + 0.04),
					trailingSpace,
				});
			} else if (trailingSpace && words.length > 0) {
				words[words.length - 1].trailingSpace = true;
			}
		} else {
			const trimmed = rawText.trim();
			if (trimmed) plainParts.push(trimmed);
		}
	}

	const text =
		words.length > 0
			? words
					.map((w, idx) =>
						w.trailingSpace && idx < words.length - 1 ? `${w.text} ` : w.text,
					)
					.join("")
			: plainParts.join(" ").trim();

	return { words, text, translation, roman, bg };
}

export function parseTTML(xmlText: string): TtmlLine[] {
	if (!xmlText || !xmlText.includes("<")) return [];
	const doc = new DOMParser().parseFromString(xmlText, "application/xml");
	if (doc.querySelector("parsererror")) return [];

	const pNodes = Array.from(doc.getElementsByTagName("p"));
	if (pNodes.length === 0) return [];

	let primaryAgent: string | null = null;
	const lines: TtmlLine[] = [];

	pNodes.forEach((p, idx) => {
		const parsed = extractSpanWords(p);
		if (!parsed.text && parsed.words.length === 0) return;

		const agent = getAttr(p, "agent");
		if (agent && !primaryAgent) {
			primaryAgent = agent;
		}
		const isDuet = Boolean(agent && primaryAgent && agent !== primaryAgent);

		const pBeginAttr = p.getAttribute("begin");
		const pEndAttr = p.getAttribute("end");
		const startTime =
			pBeginAttr !== null
				? parseTtmlTimestamp(pBeginAttr)
				: (parsed.words[0]?.startTime ?? 0);
		const endTime =
			pEndAttr !== null
				? parseTtmlTimestamp(pEndAttr)
				: (parsed.words[parsed.words.length - 1]?.endTime ?? startTime + 3);

		lines.push({
			id: getAttr(p, "key") || `ttml-${idx}`,
			startTime,
			endTime: Math.max(endTime, startTime + 0.1),
			words: parsed.words,
			text: parsed.text,
			translation: parsed.translation,
			roman: parsed.roman,
			isDuet,
			bg: parsed.bg,
		});
	});

	lines.sort((a, b) => a.startTime - b.startTime);
	return lines;
}

export async function fetchAmllTtml(
	ncmId?: string,
	signal?: AbortSignal,
): Promise<TtmlLine[] | null> {
	if (!ncmId || !/^\d+$/.test(ncmId)) return null;
	if (ttmlCache.has(ncmId)) {
		return ttmlCache.get(ncmId) ?? null;
	}

	for (const buildUrl of AMLL_MIRRORS) {
		if (signal?.aborted) return null;
		const controller = new AbortController();
		const timer = window.setTimeout(() => controller.abort(), 3600);
		const onExternalAbort = () => controller.abort();
		signal?.addEventListener("abort", onExternalAbort, { once: true });

		try {
			const res = await fetch(buildUrl(ncmId), {
				signal: controller.signal,
				cache: "force-cache",
			});
			if (res.status === 404) {
				ttmlCache.set(ncmId, null);
				return null;
			}
			if (!res.ok) continue;

			const xml = await res.text();
			const parsed = parseTTML(xml);
			if (parsed.length > 0) {
				ttmlCache.set(ncmId, parsed);
				return parsed;
			}
			ttmlCache.set(ncmId, null);
			return null;
		} catch {
			if (signal?.aborted) return null;
			// Try next mirror on transient network error
		} finally {
			window.clearTimeout(timer);
			signal?.removeEventListener("abort", onExternalAbort);
		}
	}

	return null;
}

export function findTtmlLineIndexAtTime(
	lines: TtmlLine[],
	time: number,
): number {
	if (lines.length === 0) return -1;
	let active = -1;
	for (let i = 0; i < lines.length; i++) {
		if (time >= lines[i].startTime - 0.04) {
			active = i;
		} else {
			break;
		}
	}
	return active;
}
