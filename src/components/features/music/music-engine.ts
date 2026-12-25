import { findLyricIndexAtTime, formatTime, parseLRC } from "./lrc-parser";
import {
	fetchMetingPlaylist,
	fetchRemoteLyrics,
	isRemoteLrcSource,
} from "./meting-loader";
import type { LyricLine, MusicManagerConfig, Track } from "./music-types";

function emit(name: string, detail?: Record<string, unknown>): void {
	window.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
}

export function initMusicManager(): void {
	if (window.__fireflyMusic) return;

	const configEl = document.getElementById("tea-music-config");
	if (!configEl?.dataset.config) return;

	let config: MusicManagerConfig;
	try {
		config = JSON.parse(configEl.dataset.config) as MusicManagerConfig;
	} catch {
		return;
	}

	// Keep the Audio instance detached in memory so Astro ClientRouter body swaps
	// never disconnect it from the DOM and trigger an involuntary browser pause.
	const audio = new Audio();
	audio.crossOrigin = "anonymous";
	audio.preload = "none";

	let savedVol: string | null = null;
	try {
		savedVol = localStorage.getItem("music-player-volume");
	} catch {
		// The player must still initialize when storage access is blocked.
	}
	const state = {
		playlist: [] as Track[],
		currentIndex: 0,
		isPlaying: false,
		playMode:
			config.playMode === "random" ? 2 : config.playMode === "one" ? 1 : 0,
		volume:
			savedVol !== null ? Number.parseFloat(savedVol) : (config.volume ?? 0.7),
		isMuted: false,
		lyrics: [] as LyricLine[],
		currentLrcIndex: -1,
		initialized: false,
		initializing: false,
		error: null as string | null,
	};

	function loadLyrics(track: Track): void {
		state.lyrics = [];
		state.currentLrcIndex = -1;

		if (!track.lrc) {
			emit("fm:lyrics", { lyrics: [], status: "none" });
			return;
		}

		if (isRemoteLrcSource(track.lrc)) {
			emit("fm:lyrics", { lyrics: [], status: "loading" });
			fetchRemoteLyrics(track.lrc)
				.then((parsed) => {
					state.lyrics = parsed;
					emit("fm:lyrics", { lyrics: state.lyrics, status: "loaded" });
				})
				.catch(() => {
					state.lyrics = [];
					emit("fm:lyrics", { lyrics: [], status: "failed" });
				});
		} else {
			state.lyrics = parseLRC(track.lrc);
			emit("fm:lyrics", {
				lyrics: state.lyrics,
				status: state.lyrics.length > 0 ? "loaded" : "none",
			});
		}
	}

	function loadTrack(index: number, autoPlay: boolean): void {
		if (index < 0 || index >= state.playlist.length) return;
		state.currentIndex = index;
		const track = state.playlist[index];

		state.isPlaying = autoPlay;
		audio.src = track.url;
		loadLyrics(track);
		emit("fm:track", { index, track, autoPlay });

		if (autoPlay) {
			audio
				.play()
				.then(() => {
					state.isPlaying = true;
					emit("fm:play-state", { isPlaying: true });
				})
				.catch((e) => {
					state.isPlaying = false;
					emit("fm:play-state", { isPlaying: false });
					console.warn("Autoplay blocked:", e);
				});
		} else {
			emit("fm:play-state", { isPlaying: false });
		}
	}

	function togglePlay(): void {
		if (audio.paused) {
			void audio.play().then(() => {
				state.isPlaying = true;
				emit("fm:play-state", { isPlaying: true });
			});
		} else {
			audio.pause();
			state.isPlaying = false;
			emit("fm:play-state", { isPlaying: false });
		}
	}

	function playNext(auto?: boolean): void {
		if (state.playMode === 1 && auto) {
			audio.currentTime = 0;
			void audio.play();
			return;
		}
		const nextIndex =
			state.playMode === 2
				? Math.floor(Math.random() * state.playlist.length)
				: (state.currentIndex + 1) % state.playlist.length;
		loadTrack(nextIndex, true);
	}

	function playPrev(): void {
		const prevIndex =
			state.playMode === 2
				? Math.floor(Math.random() * state.playlist.length)
				: (state.currentIndex - 1 + state.playlist.length) %
					state.playlist.length;
		loadTrack(prevIndex, true);
	}

	function cyclePlayMode(): void {
		state.playMode = (state.playMode + 1) % 3;
		emit("fm:mode", { playMode: state.playMode });
	}

	function setVolume(val: number): void {
		const clamped = Math.max(0, Math.min(1, val));
		state.volume = clamped;
		state.isMuted = false;
		audio.volume = clamped;
		audio.muted = false;
		try {
			localStorage.setItem("music-player-volume", clamped.toString());
		} catch {
			// Audio and the UI still share the in-memory volume.
		}
		emit("fm:volume", { volume: clamped, isMuted: false });
	}

	function toggleMute(): void {
		state.isMuted = !state.isMuted;
		audio.muted = state.isMuted;
		emit("fm:volume", { volume: state.volume, isMuted: state.isMuted });
	}

	function seek(percent: number): void {
		if (!audio.duration) return;
		audio.currentTime = Math.max(0, Math.min(1, percent)) * audio.duration;
	}

	function seekToTime(time: number): void {
		if (!audio.duration) return;
		audio.currentTime = Math.max(0, Math.min(time, audio.duration));
	}

	function playTrackByIndex(index: number): void {
		if (index === state.currentIndex && !audio.paused) {
			togglePlay();
		} else {
			loadTrack(index, true);
		}
	}

	audio.addEventListener("timeupdate", () => {
		if (Number.isNaN(audio.duration)) return;
		const ct = audio.currentTime;
		const dur = audio.duration;
		const pct = (ct / dur) * 100;

		emit("fm:time", {
			currentTime: ct,
			duration: dur,
			progress: pct,
			currentTimeStr: formatTime(ct),
			durationStr: formatTime(dur),
		});

		if (state.lyrics.length > 0) {
			const idx = findLyricIndexAtTime(state.lyrics, ct);
			if (idx !== state.currentLrcIndex) {
				state.currentLrcIndex = idx;
				emit("fm:lrc-index", { index: idx });
			}
		}
	});

	audio.addEventListener("ended", () => playNext(true));

	audio.addEventListener("error", () => {
		state.error = "Audio playback error";
		emit("fm:error", { message: state.error });
	});

	let initPromise: Promise<void> | null = null;

	function init(): Promise<void> {
		if (state.initialized) return Promise.resolve();
		if (initPromise) return initPromise;
		state.initializing = true;

		initPromise = (async () => {
			try {
				if (config.mode === "meting" && config.meting) {
					state.playlist = await fetchMetingPlaylist(config.meting);
				} else if (config.mode === "local") {
					state.playlist = config.localPlaylist || [];
				}

				if (state.playlist.length > 0) {
					audio.volume = state.volume;
					const startIndex =
						state.playMode === 2
							? Math.floor(Math.random() * state.playlist.length)
							: 0;
					state.initialized = true;

					emit("fm:init", {
						playlist: state.playlist,
						playMode: state.playMode,
						volume: state.volume,
						isMuted: state.isMuted,
					});

					loadTrack(startIndex, false);
				} else {
					state.initialized = true;
					emit("fm:init", {
						playlist: [],
						playMode: state.playMode,
						volume: state.volume,
						isMuted: state.isMuted,
					});
					emit("fm:error", { message: config.i18n.noSongs });
				}
			} catch (e) {
				console.error("Music Manager init error:", e);
				state.initialized = true;
				emit("fm:init", {
					playlist: [],
					playMode: state.playMode,
					volume: state.volume,
					isMuted: state.isMuted,
				});
				emit("fm:error", { message: config.i18n.error });
			} finally {
				state.initializing = false;
				initPromise = null;
			}
		})();

		return initPromise;
	}

	window.__fireflyMusic = {
		init,
		getPreciseTime: () => audio.currentTime || 0,
		getState() {
			const track = state.playlist[state.currentIndex] || null;
			return {
				playlist: state.playlist,
				currentIndex: state.currentIndex,
				track,
				isPlaying: state.isPlaying,
				playMode: state.playMode,
				volume: state.volume,
				isMuted: state.isMuted,
				currentTime: audio.currentTime,
				duration: audio.duration || 0,
				progress: audio.duration
					? (audio.currentTime / audio.duration) * 100
					: 0,
				currentTimeStr: formatTime(audio.currentTime),
				durationStr: formatTime(audio.duration),
				lyrics: state.lyrics,
				currentLrcIndex: state.currentLrcIndex,
				initialized: state.initialized,
				error: state.error,
				config: config as unknown as Record<string, unknown>,
			};
		},
		togglePlay,
		playNext: () => playNext(false),
		playPrev,
		cyclePlayMode,
		setVolume,
		toggleMute,
		seek,
		seekToTime,
		playTrackByIndex,
		loadTrack,
	};
}
