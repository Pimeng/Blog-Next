export interface LyricsPrefs {
	side: "right" | "left";
	scale: number; // 0.8 ~ 1.35
	offsetY: number; // -30 ~ 30 (vh)
	edgeOffset: number; // 4 ~ 64 (px)
	timeOffset: number; // -3.0 ~ 3.0 (seconds, positive = earlier)
}

export const LYRICS_COLLAPSED_KEY = "tea-vertical-lyrics-collapsed";
export const LYRICS_PREFS_KEY = "tea-vertical-lyrics-prefs";

export const DEFAULT_PREFS: LyricsPrefs = {
	side: "right",
	scale: 1,
	offsetY: 0,
	edgeOffset: 14,
	timeOffset: 0,
};

export function clamp(val: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, val));
}

export function loadLyricsPrefs(): LyricsPrefs {
	try {
		const raw = localStorage.getItem(LYRICS_PREFS_KEY);
		if (!raw) return { ...DEFAULT_PREFS };
		const parsed = JSON.parse(raw) as Partial<LyricsPrefs>;
		return {
			side: parsed.side === "left" ? "left" : "right",
			scale: clamp(Number(parsed.scale) || 1, 0.8, 1.35),
			offsetY: clamp(Number(parsed.offsetY) || 0, -30, 30),
			edgeOffset: clamp(
				Number.isFinite(Number(parsed.edgeOffset))
					? Number(parsed.edgeOffset)
					: DEFAULT_PREFS.edgeOffset,
				4,
				64,
			),
			timeOffset: clamp(Number(parsed.timeOffset) || 0, -3, 3),
		};
	} catch {
		return { ...DEFAULT_PREFS };
	}
}

export function saveLyricsPrefs(next: LyricsPrefs): void {
	try {
		localStorage.setItem(LYRICS_PREFS_KEY, JSON.stringify(next));
	} catch {
		// ignore storage errors
	}
}

export function computeContextMenuPosition(
	clientX: number,
	clientY: number,
	viewportW: number,
	viewportH: number,
): { x: number; y: number } {
	const menuW = 248;
	const menuH = 310;
	const pad = 12;
	return {
		x: clamp(
			clientX + menuW + pad > viewportW ? clientX - menuW : clientX,
			pad,
			Math.max(pad, viewportW - menuW - pad),
		),
		y: clamp(
			clientY + menuH + pad > viewportH ? viewportH - menuH - pad : clientY,
			pad,
			Math.max(pad, viewportH - menuH - pad),
		),
	};
}
