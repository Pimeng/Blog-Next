import type { LyricLine } from "./music-types";

export function formatTime(seconds: number): string {
	if (!seconds || Number.isNaN(seconds)) return "0:00";
	const min = Math.floor(seconds / 60);
	const sec = Math.floor(seconds % 60);
	return `${min}:${sec < 10 ? "0" : ""}${sec}`;
}

export function parseLRC(lrc: string): LyricLine[] {
	if (!lrc) return [];
	const lines = lrc.split("\n");
	const result: LyricLine[] = [];
	const timeReg = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/g;
	for (const line of lines) {
		const matches = Array.from(line.matchAll(timeReg));
		if (matches.length > 0) {
			const text = line.replace(timeReg, "").trim();
			if (text) {
				for (const match of matches) {
					const m = Number.parseInt(match[1], 10);
					const s = Number.parseInt(match[2], 10);
					const ms = Number.parseInt(match[3], 10);
					const time =
						m * 60 + s + ms / (match[3].length === 3 ? 1000 : 100);
					result.push({ time, text });
				}
			}
		}
	}
	return result.sort((a, b) => a.time - b.time);
}

export function findLyricIndexAtTime(
	lyrics: LyricLine[],
	timeSec: number,
): number {
	let idx = -1;
	for (let i = 0; i < lyrics.length; i++) {
		if (timeSec >= lyrics[i].time) idx = i;
		else break;
	}
	return idx;
}
