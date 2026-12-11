export interface Track {
	name: string;
	artist: string;
	url: string;
	pic?: string;
	lrc?: string;
	ncmId?: string;
}

export interface LyricLine {
	time: number;
	text: string;
}

export interface MusicManagerConfig {
	mode?: "meting" | "local";
	meting?: {
		api?: string;
		server?: string;
		type?: string;
		id?: string;
		auth?: string;
		fallbackApis?: string[];
	};
	localPlaylist?: Track[];
	volume?: number;
	playMode?: "list" | "one" | "random";
	showLyrics?: boolean;
	i18n: Record<string, string>;
}

export interface MusicState {
	playlist: Track[];
	currentIndex: number;
	track: Track | null;
	isPlaying: boolean;
	playMode: number;
	volume: number;
	isMuted: boolean;
	currentTime: number;
	duration: number;
	progress: number;
	currentTimeStr: string;
	durationStr: string;
	lyrics: LyricLine[];
	currentLrcIndex: number;
	initialized: boolean;
	error: string | null;
	config: Record<string, unknown>;
}

export interface FireflyMusicAPI {
	init: () => Promise<void>;
	getState: () => MusicState;
	getPreciseTime: () => number;
	togglePlay: () => void;
	playNext: () => void;
	playPrev: () => void;
	cyclePlayMode: () => void;
	setVolume: (val: number) => void;
	toggleMute: () => void;
	seek: (percent: number) => void;
	seekToTime: (time: number) => void;
	playTrackByIndex: (index: number) => void;
	loadTrack: (index: number, autoPlay: boolean) => void;
}

export interface MusicTimeDetail {
	currentTime: number;
	duration: number;
	progress: number;
	currentTimeStr: string;
	durationStr: string;
}

export interface MusicLyricsDetail {
	lyrics: LyricLine[];
	status: "none" | "loading" | "loaded" | "failed";
}
