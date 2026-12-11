import { parseLRC } from "./lrc-parser";
import type { LyricLine, MusicManagerConfig, Track } from "./music-types";

interface MetingRawItem {
	id?: string | number;
	title?: string;
	name?: string;
	author?: string;
	artist?: string;
	url: string;
	pic?: string;
	cover?: string;
	lrc?: string;
}

function extractNcmId(
	item: MetingRawItem,
	server?: string,
): string | undefined {
	if (server && server.toLowerCase() !== "netease") return undefined;
	if (item.id !== undefined && /^\d+$/.test(String(item.id).trim())) {
		return String(item.id).trim();
	}
	for (const candidate of [item.lrc, item.url]) {
		if (!candidate) continue;
		const match = candidate.match(/[?&]id=(\d+)/);
		if (match?.[1]) return match[1];
	}
	return undefined;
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
					ncmId: extractNcmId(item, meting.server),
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
