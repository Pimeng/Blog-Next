import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

export interface ExtractedAccent {
	main: string;
	soft: string;
}

const CACHE_FILE = path.join(
	process.cwd(),
	".astro",
	"friend-avatar-colors.json",
);
const FETCH_TIMEOUT_MS = 3500;

let memoryCache: Record<string, ExtractedAccent | null> | null = null;

function loadDiskCache(): Record<string, ExtractedAccent | null> {
	if (memoryCache) return memoryCache;
	try {
		if (fs.existsSync(CACHE_FILE)) {
			const parsed = JSON.parse(fs.readFileSync(CACHE_FILE, "utf-8"));
			if (parsed && typeof parsed === "object") {
				memoryCache = parsed;
				return memoryCache!;
			}
		}
	} catch {
		// ignore corrupt cache
	}
	memoryCache = {};
	return memoryCache;
}

function saveDiskCache(cache: Record<string, ExtractedAccent | null>): void {
	try {
		fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
		fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), "utf-8");
	} catch {
		// ignore read-only fs
	}
}

function rgbToHsl(
	r: number,
	g: number,
	b: number,
): { h: number; s: number; l: number } {
	const rn = r / 255;
	const gn = g / 255;
	const bn = b / 255;
	const max = Math.max(rn, gn, bn);
	const min = Math.min(rn, gn, bn);
	const l = (max + min) / 2;
	if (max === min) return { h: 0, s: 0, l };

	const d = max - min;
	const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
	let h = 0;
	if (max === rn) {
		h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
	} else if (max === gn) {
		h = ((bn - rn) / d + 2) / 6;
	} else {
		h = ((rn - gn) / d + 4) / 6;
	}
	return { h: h * 360, s, l };
}

function hslToRgb(
	h: number,
	s: number,
	l: number,
): { r: number; g: number; b: number } {
	const hn = ((h % 360) + 360) % 360 / 360;
	if (s === 0) {
		const v = Math.round(l * 255);
		return { r: v, g: v, b: v };
	}
	const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
	const p = 2 * l - q;
	const hue2rgb = (t: number) => {
		let tt = t;
		if (tt < 0) tt += 1;
		if (tt > 1) tt -= 1;
		if (tt < 1 / 6) return p + (q - p) * 6 * tt;
		if (tt < 1 / 2) return q;
		if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
		return p;
	};
	return {
		r: Math.round(hue2rgb(hn + 1 / 3) * 255),
		g: Math.round(hue2rgb(hn) * 255),
		b: Math.round(hue2rgb(hn - 1 / 3) * 255),
	};
}

function toHex(r: number, g: number, b: number): string {
	return `#${[r, g, b]
		.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
		.join("")}`;
}

function clamp(v: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, v));
}

function extractVibrantAccentFromRgba(
	data: Buffer,
): ExtractedAccent | null {
	const BUCKETS = 24;
	const buckets = Array.from({ length: BUCKETS }, () => ({
		weight: 0,
		r: 0,
		g: 0,
		b: 0,
	}));

	for (let i = 0; i < data.length; i += 4) {
		const r = data[i];
		const g = data[i + 1];
		const b = data[i + 2];
		const a = data[i + 3];
		if (a < 140) continue;

		const { h, s, l } = rgbToHsl(r, g, b);
		// Skip near-black, near-white, and desaturated grays
		if (l < 0.12 || l > 0.9 || s < 0.14) continue;

		const lScore = 1 - Math.abs(l - 0.52) * 1.4;
		const weight = s * s * Math.max(0.15, lScore);
		const idx = Math.floor((h % 360) / (360 / BUCKETS)) % BUCKETS;
		buckets[idx].weight += weight;
		buckets[idx].r += r * weight;
		buckets[idx].g += g * weight;
		buckets[idx].b += b * weight;
	}

	let best = buckets[0];
	for (const b of buckets) {
		if (b.weight > best.weight) best = b;
	}
	if (best.weight < 0.4) return null;

	const avgR = best.r / best.weight;
	const avgG = best.g / best.weight;
	const avgB = best.b / best.weight;
	const hsl = rgbToHsl(avgR, avgG, avgB);

	// Harmonize saturation & lightness for dark-cosmos cards + white text contrast on warp button/portal
	const harmonizedS = clamp(hsl.s * 1.08, 0.52, 0.84);
	// Yellow/lime hues look brighter perceptually -> slightly lower lightness for crisp white text
	const isYellowish = hsl.h >= 42 && hsl.h <= 85;
	const harmonizedL = clamp(
		hsl.l,
		isYellowish ? 0.48 : 0.54,
		isYellowish ? 0.56 : 0.65,
	);

	const { r, g, b } = hslToRgb(hsl.h, harmonizedS, harmonizedL);
	return {
		main: toHex(r, g, b),
		soft: `rgba(${r}, ${g}, ${b}, 0.22)`,
	};
}

async function fetchImageBuffer(imgurl: string): Promise<Buffer | null> {
	const trimmed = imgurl.trim();
	if (!trimmed) return null;

	// Local public asset path
	if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
		const localPath = path.join(process.cwd(), "public", trimmed);
		if (fs.existsSync(localPath)) {
			return fs.readFileSync(localPath);
		}
		return null;
	}

	const url = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
	try {
		const res = await fetch(url, {
			signal: controller.signal,
			headers: {
				Accept: "image/*,*/*;q=0.8",
				"User-Agent": "Mozilla/5.0 (compatible; TeaHouseBot/1.0)",
			},
		});
		if (!res.ok) return null;
		const ab = await res.arrayBuffer();
		return Buffer.from(ab);
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}

export async function extractAvatarAccent(
	imgurl: string,
): Promise<ExtractedAccent | null> {
	const key = imgurl.trim();
	if (!key) return null;

	const cache = loadDiskCache();
	if (Object.hasOwn(cache, key)) {
		return cache[key];
	}

	const buf = await fetchImageBuffer(key);
	if (!buf || buf.length === 0) {
		cache[key] = null;
		return null;
	}

	try {
		const { data } = await sharp(buf)
			.resize(32, 32, { fit: "cover" })
			.ensureAlpha()
			.raw()
			.toBuffer({ resolveWithObject: true });

		const accent = extractVibrantAccentFromRgba(data);
		cache[key] = accent;
		return accent;
	} catch {
		// e.g. unsupported format like .ico
		cache[key] = null;
		return null;
	}
}

export async function extractAvatarAccents(
	urls: string[],
): Promise<Map<string, ExtractedAccent | null>> {
	const cache = loadDiskCache();
	const unique = Array.from(new Set(urls.map((u) => u.trim()).filter(Boolean)));
	const uncached = unique.filter((u) => !Object.hasOwn(cache, u));

	if (uncached.length > 0) {
		await Promise.all(uncached.map((u) => extractAvatarAccent(u)));
		saveDiskCache(cache);
	}

	const result = new Map<string, ExtractedAccent | null>();
	for (const u of unique) {
		result.set(u, cache[u] ?? null);
	}
	return result;
}
