import type {
	FireflyMusicAPI,
	MusicLyricsDetail,
	MusicTimeDetail,
} from "./music-types";

export function getMusicApi(): FireflyMusicAPI | undefined {
	if (typeof window === "undefined") return undefined;
	return window.__fireflyMusic;
}

export interface MusicEventHandlers {
	onInit?: () => void;
	onTrack?: () => void;
	onPlayState?: (isPlaying: boolean) => void;
	onTime?: (detail: MusicTimeDetail) => void;
	onLyrics?: (detail: MusicLyricsDetail) => void;
	onLrcIndex?: (index: number) => void;
	onMode?: (playMode: number) => void;
	onVolume?: (detail: { volume?: number; isMuted?: boolean }) => void;
	onError?: (message: string) => void;
}

export function subscribeMusicEvents(handlers: MusicEventHandlers): () => void {
	const onInit = () => handlers.onInit?.();
	const onTrack = () => handlers.onTrack?.();
	const onPlayState = (e: Event) => {
		const isPlaying = Boolean(
			(e as CustomEvent<{ isPlaying?: boolean }>).detail?.isPlaying,
		);
		handlers.onPlayState?.(isPlaying);
	};
	const onTime = (e: Event) => {
		const d = (e as CustomEvent<MusicTimeDetail>).detail;
		if (d) handlers.onTime?.(d);
	};
	const onLyrics = (e: Event) => {
		const d = (e as CustomEvent<MusicLyricsDetail>).detail;
		if (d) handlers.onLyrics?.(d);
	};
	const onLrcIndex = (e: Event) => {
		const idx = (e as CustomEvent<{ index?: number }>).detail?.index ?? -1;
		handlers.onLrcIndex?.(idx);
	};
	const onMode = (e: Event) => {
		const mode = (e as CustomEvent<{ playMode?: number }>).detail?.playMode;
		if (typeof mode === "number") handlers.onMode?.(mode);
	};
	const onVolume = (e: Event) => {
		const d = (e as CustomEvent<{ volume?: number; isMuted?: boolean }>).detail;
		if (d) handlers.onVolume?.(d);
	};
	const onError = (e: Event) => {
		const msg =
			(e as CustomEvent<{ message?: string }>).detail?.message || "加载失败";
		handlers.onError?.(msg);
	};

	window.addEventListener("fm:init", onInit);
	window.addEventListener("fm:track", onTrack);
	window.addEventListener("fm:play-state", onPlayState);
	window.addEventListener("fm:time", onTime);
	window.addEventListener("fm:lyrics", onLyrics);
	window.addEventListener("fm:lrc-index", onLrcIndex);
	window.addEventListener("fm:mode", onMode);
	window.addEventListener("fm:volume", onVolume);
	window.addEventListener("fm:error", onError);

	return () => {
		window.removeEventListener("fm:init", onInit);
		window.removeEventListener("fm:track", onTrack);
		window.removeEventListener("fm:play-state", onPlayState);
		window.removeEventListener("fm:time", onTime);
		window.removeEventListener("fm:lyrics", onLyrics);
		window.removeEventListener("fm:lrc-index", onLrcIndex);
		window.removeEventListener("fm:mode", onMode);
		window.removeEventListener("fm:volume", onVolume);
		window.removeEventListener("fm:error", onError);
	};
}
