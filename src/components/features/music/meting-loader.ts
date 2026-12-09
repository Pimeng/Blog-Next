import { parseLRC } from "./lrc-parser";
import type { LyricLine, MusicManagerConfig, Track } from "./music-types";

interface MetingRawItem {
	title?: string;
	name?: string;
	author?: string;
	artist?: string;
	url: string;
	pic?: string;
	cover?: string;
	lrc?: string;
}

export async function fetchMetingPlaylist(
	meting: NonNullable<MusicManagerConfig["meting"]>,
): Promise<Track[]> {
	const apis: string[] = [meting.api || ""].concat(meting.fallbackApis || []);

	for (const baseApi of apis) {
		if (!baseApi) continue;
		try {
			let fetchUrl = baseApi
				.replace(":server", meting.server || "")
				.replace(":type", meting.type || "")
				.replace(":id", meting.id || "")
				.replace(":r", String(Math.random()));
			if (meting.auth) fetchUrl += `&auth=${meting.auth}`;

			const res = await fetch(fetchUrl);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = (await res.json()) as unknown;

			if (Array.isArray(data) && data.length > 0) {
				return (data as MetingRawItem[]).map((item) => ({
					name: item.title || item.name || "Unknown",
					artist: item.author || item.artist || "Unknown",
					url: item.url,
					pic: item.pic || item.cover || "",
					lrc: item.lrc,
				}));
			}
		} catch (e) {
			console.warn(`Meting API failed for ${baseApi}`, e);
		}
	}
	throw new Error("All Meting APIs failed");
}

export function isRemoteLrcSource(lrc: string): boolean {
	return (
		/^(https?:)?\/\//.test(lrc) ||
		lrc.startsWith("/") ||
		/\.(lrc|txt)(\?|#|$)/i.test(lrc)
	);
}

export async function fetchRemoteLyrics(url: string): Promise<LyricLine[]> {
	const res = await fetch(url);
	const text = await res.text();
	return parseLRC(text);
}
