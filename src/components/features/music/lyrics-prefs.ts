export type LyricsOrientationMode = "auto" | "vertical" | "horizontal";

export interface LyricsPrefs {
	side: "right" | "left";
	orientationMode: LyricsOrientationMode;
	scale: number; // 0.8 ~ 1.35
	offsetY: number; // -42 ~ 42 (vh)
	edgeOffset: number; // 4 ~ 1600 (px, clamped to viewport at runtime)
	mobileBottom: number; // 12 ~ 600 (px from bottom on mobile)
	timeOffset: number; // -3.0 ~ 3.0 (seconds, positive = earlier)
}

export const LYRICS_COLLAPSED_KEY = "tea-vertical-lyrics-collapsed";
export const LYRICS_PREFS_KEY = "tea-vertical-lyrics-prefs";

export const DEFAULT_PREFS: LyricsPrefs = {
	side: "right",
	orientationMode: "auto",
	scale: 1,
	offsetY: 0,
	edgeOffset: 14,
	mobileBottom: 12,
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
			orientationMode:
				parsed.orientationMode === "vertical" ||
				parsed.orientationMode === "horizontal"
					? parsed.orientationMode
					: "auto",
			scale: clamp(Number(parsed.scale) || 1, 0.8, 1.35),
			offsetY: clamp(Number(parsed.offsetY) || 0, -42, 42),
			edgeOffset: clamp(
				Number.isFinite(Number(parsed.edgeOffset))
					? Number(parsed.edgeOffset)
					: DEFAULT_PREFS.edgeOffset,
				4,
				1600,
			),
			mobileBottom: clamp(
				Number.isFinite(Number(parsed.mobileBottom))
					? Number(parsed.mobileBottom)
					: DEFAULT_PREFS.mobileBottom,
				12,
				600,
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
	const menuH = 240;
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
