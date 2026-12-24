<script lang="ts">
	import { onDestroy, onMount } from "svelte";
	import FluidMeshBg from "@/components/features/music/FluidMeshBg.svelte";
	import { isMetaLine } from "@/components/features/music/lyrics-parser";
	import type { LrcDisplayGroup } from "@/components/features/music/MeiloXLyricsView.svelte";
	import MeiloXMobilePlayer from "@/components/features/music/MeiloXMobilePlayer.svelte";
	import {
		getMusicApi,
		subscribeMusicEvents,
	} from "@/components/features/music/music-client";
	import type {
		LyricLine,
		Track,
	} from "@/components/features/music/music-types";
	import RnpDesktopPlayer from "@/components/features/music/RnpDesktopPlayer.svelte";
	import {
		readSitePreferences,
		SITE_PREFERENCES_EVENT,
	} from "@/utils/site-preferences";
	import {
		fetchAmllTtml,
		findTtmlLineIndexAtTime,
		type TtmlLine,
	} from "@/components/features/music/ttml-parser";

	let initialized = false;
	let loading = true;
	let isPlaying = false;
	let playMode = 0;
	let currentTrack: Track | null = null;
	let playlist: Track[] = [];
	let currentIndex = 0;
	let progress = 0;
	let duration = 0;
	let preciseTime = 0;
	let volume = 0.7;
	let isMuted = false;
	let accentRgb: [number, number, number] = [198, 96, 52];
	let rnpTintRgb: [number, number, number] = [242, 224, 210];
	let dynamicBackground = true;

	let lrcLines: LyricLine[] = [];
	let currentLrcIndex = -1;
	let ttmlLines: TtmlLine[] = [];
	let ttmlLoading = false;
	let ttmlAbort: AbortController | null = null;
	let lastTtmlKey = "";
	let errorMsg: string | null = null;

	let showTranslation = true;
	let showRoman = true;
	let unsubscribe: (() => void) | null = null;
	let rafId = 0;

	function parseInlineBilingual(raw: string): {
		original: string;
		translation: string;
	} {
		const parenMatch = raw.match(/^(.+?)\s*[（(]([^()（）]{2,})[）)]$/);
		if (parenMatch) {
			const left = parenMatch[1].trim();
			const right = parenMatch[2].trim();
			const hasCjk = /[\u4e00-\u9fff]/.test(right);
			if (left && (hasCjk || right.length >= 6)) {
				return { original: left, translation: right };
			}
		}
		const slashMatch = raw.match(/^(.+?)\s+\/\s+(.+)$/);
		if (slashMatch) {
			const left = slashMatch[1].trim();
			const right = slashMatch[2].trim();
			if (left.length >= 2 && right.length >= 2) {
				return { original: left, translation: right };
			}
		}
		return { original: raw, translation: "" };
	}

	function groupLrcLines(
		lines: LyricLine[],
		track: Track | null,
	): LrcDisplayGroup[] {
		const groups: LrcDisplayGroup[] = [];
		let i = 0;
		while (i < lines.length) {
			const curr = lines[i];
			const currText = curr.text.trim();
			if (!currText) {
				i += 1;
				continue;
			}
			const next = i + 1 < lines.length ? lines[i + 1] : null;
			if (next && Math.abs(next.time - curr.time) < 0.05) {
				const nextText = next.text.trim();
				if (
					nextText &&
					nextText !== currText &&
					!isMetaLine(currText, track) &&
					!isMetaLine(nextText, track)
				) {
					groups.push({
						id: `${i}-${curr.time}`,
						time: curr.time,
						original: currText,
						translation: nextText,
						startIndex: i,
						endIndex: i + 1,
					});
					i += 2;
					continue;
				}
			}
			const { original, translation } = parseInlineBilingual(currText);
			groups.push({
				id: `${i}-${curr.time}`,
				time: curr.time,
				original,
				translation,
				startIndex: i,
				endIndex: i,
			});
			i += 1;
		}
		return groups;
	}

	function loadTtmlForTrack(track: Track | null) {
		const key = track?.ncmId || "";
		if (key === lastTtmlKey) return;
		lastTtmlKey = key;

		if (ttmlAbort) {
			ttmlAbort.abort();
			ttmlAbort = null;
		}
		ttmlLines = [];
		if (!key) {
			ttmlLoading = false;
			return;
		}

		const controller = new AbortController();
		ttmlAbort = controller;
		ttmlLoading = true;

		void fetchAmllTtml(key, controller.signal)
			.then((parsed) => {
				if (controller.signal.aborted) return;
				ttmlLines = parsed ?? [];
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					ttmlLoading = false;
				}
			});
	}

	function startTimeLoop() {
		if (rafId !== 0) return;
		const tickFrame = () => {
			if (!isPlaying) {
				rafId = 0;
				return;
			}
			const api = getMusicApi();
			if (api) {
				preciseTime = api.getPreciseTime();
				if (duration > 0) {
					progress = Math.min(100, (preciseTime / duration) * 100);
				}
			}
			rafId = requestAnimationFrame(tickFrame);
		};
		rafId = requestAnimationFrame(tickFrame);
	}

	function stopTimeLoop() {
		if (rafId !== 0) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
	}

	function syncFromApi() {
		const api = getMusicApi();
		if (!api) return;
		const st = api.getState();
		initialized = st.initialized;
		loading = !st.initialized && (st.playlist?.length || 0) === 0 && !st.error;
		isPlaying = st.isPlaying;
		playMode = st.playMode ?? 0;
		currentTrack = st.track;
		playlist = st.playlist || [];
		currentIndex = st.currentIndex || 0;
		progress = st.progress || 0;
		duration = st.duration || 0;
		preciseTime = api.getPreciseTime();
		volume = st.volume ?? 0.7;
		isMuted = st.isMuted ?? false;
		lrcLines = st.lyrics || [];
		currentLrcIndex = st.currentLrcIndex ?? -1;
		errorMsg = st.error;

		loadTtmlForTrack(st.track);
		if (isPlaying) startTimeLoop();
		else stopTimeLoop();
	}

	function handleTogglePlay() {
		const api = getMusicApi();
		if (!api) return;
		if (!initialized) {
			void api.init().then(() => {
				setTimeout(() => api.togglePlay(), 220);
			});
			return;
		}
		api.togglePlay();
	}

	function handlePrev() {
		getMusicApi()?.playPrev();
	}

	function handleNext() {
		getMusicApi()?.playNext();
	}

	function handleCycleMode() {
		getMusicApi()?.cyclePlayMode();
	}

	function handleToggleMute() {
		getMusicApi()?.toggleMute();
	}

	function handleVolumeChange(val: number) {
		getMusicApi()?.setVolume(val);
	}

	function handleSeekPercent(pct: number) {
		const api = getMusicApi();
		if (!api) return;
		api.seek(pct);
		preciseTime = api.getPreciseTime();
		progress = pct * 100;
	}

	function handleSeekTime(time: number) {
		const api = getMusicApi();
		if (!api) return;
		api.seekToTime(time);
		preciseTime = time;
		if (duration > 0) progress = Math.min(100, (time / duration) * 100);
		if (!isPlaying) api.togglePlay();
	}

	function handleSelectTrack(idx: number) {
		getMusicApi()?.playTrackByIndex(idx);
	}

	function handleRetry() {
		loading = true;
		errorMsg = null;
		const api = getMusicApi();
		if (api) {
			void api.init().finally(() => {
				syncFromApi();
				loading = false;
			});
		}
	}

	function syncDynamicBackground() {
		dynamicBackground =
			document.documentElement.dataset.teaMusicBg !== "static";
	}

	function maybeAutoPlay() {
		if (!readSitePreferences().autoPlayMusic) return;
		const api = getMusicApi();
		if (!api) return;
		const st = api.getState();
		if (!st.initialized || st.isPlaying || st.playlist.length === 0) return;
		api.loadTrack(st.currentIndex, true);
	}

	onMount(() => {
		syncDynamicBackground();
		const api = getMusicApi();
		syncFromApi();
		if (api && !api.getState().initialized) {
			loading = true;
			void api.init().finally(() => {
				syncFromApi();
				maybeAutoPlay();
				loading = false;
			});
		} else {
			loading = false;
			maybeAutoPlay();
		}
		window.addEventListener(SITE_PREFERENCES_EVENT, syncDynamicBackground);

		unsubscribe = subscribeMusicEvents({
			onInit: () => {
				syncFromApi();
				loading = false;
			},
			onTrack: () => {
				syncFromApi();
			},
			onPlayState: (playing) => {
				isPlaying = playing;
				if (playing) startTimeLoop();
				else stopTimeLoop();
			},
			onTime: (d) => {
				progress = d.progress || 0;
				duration = d.duration || duration;
				preciseTime = d.currentTime || 0;
			},
			onLyrics: (d) => {
				lrcLines = d.lyrics || [];
				currentLrcIndex = -1;
			},
			onLrcIndex: (idx) => {
				currentLrcIndex = idx;
			},
			onMode: (mode) => {
				playMode = mode;
			},
			onVolume: (d) => {
				volume = d.volume ?? volume;
				isMuted = d.isMuted ?? isMuted;
			},
			onError: (msg) => {
				errorMsg = msg;
				loading = false;
			},
		});
	});

	onDestroy(() => {
		if (typeof window === "undefined") return;
		window.removeEventListener(SITE_PREFERENCES_EVENT, syncDynamicBackground);
		unsubscribe?.();
		stopTimeLoop();
		ttmlAbort?.abort();
	});

	$: useTtml = ttmlLines.length > 0;
	$: lrcGroups = groupLrcLines(lrcLines, currentTrack);
	$: activeTtmlIndex = useTtml
		? findTtmlLineIndexAtTime(ttmlLines, preciseTime)
		: -1;
	$: activeLrcGroupIndex =
		currentLrcIndex < 0
			? -1
			: lrcGroups.findIndex(
					(g) =>
						currentLrcIndex >= g.startIndex && currentLrcIndex <= g.endIndex,
				);
	$: activeLineIndex = useTtml ? activeTtmlIndex : activeLrcGroupIndex;
	$: hasAnyTranslation = useTtml
		? ttmlLines.some((l) => Boolean(l.translation || l.bg?.translation))
		: lrcGroups.some((g) => Boolean(g.translation));
	$: hasAnyRoman = useTtml && ttmlLines.some((l) => Boolean(l.roman));
</script>

<div class="relative flex-1 w-full h-[calc(100dvh-61px)] overflow-hidden text-white">
	<!-- Shared Living Fluid Mesh Background (or static gradient in smooth mode) -->
	{#if dynamicBackground}
		<FluidMeshBg
			coverUrl={currentTrack?.pic}
			{isPlaying}
			onAccentChange={(rgb, pastel) => {
				accentRgb = rgb;
				rnpTintRgb = pastel;
			}}
		/>
	{:else}
		<div
			aria-hidden="true"
			class="fixed inset-0 z-0 pointer-events-none transition-colors duration-700"
			style={`background: radial-gradient(ellipse 85% 70% at 25% 25%, rgba(${accentRgb.join(",")}, 0.58), transparent 72%), radial-gradient(ellipse 80% 75% at 80% 80%, rgba(${accentRgb.join(",")}, 0.36), transparent 70%), #090a10;`}
		></div>
	{/if}

	<div class="relative z-10 w-full h-full">
		{#if loading}
			<div class="w-full h-full flex items-center justify-center px-4">
				<div class="px-8 py-6 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-2xl flex items-center gap-3 text-sm text-white/80">
					<span class="w-5 h-5 rounded-full border-2 border-white/80 border-t-transparent animate-spin"></span>
					<span>正在加载预设歌单…</span>
				</div>
			</div>
		{:else if errorMsg && playlist.length === 0}
			<div class="w-full h-full flex items-center justify-center px-4">
				<div class="px-8 py-7 rounded-3xl bg-white/10 border border-white/15 backdrop-blur-2xl text-center space-y-4">
					<p class="text-sm font-medium text-white/90">{errorMsg}</p>
					<button
						type="button"
						on:click={handleRetry}
						class="px-5 py-2 rounded-full bg-white/18 border border-white/20 text-xs font-semibold text-white cursor-pointer"
					>
						重新加载
					</button>
				</div>
			</div>
		{:else}
			<!-- Desktop (>= lg): 1:1 Refined Now Playing Netease Next -->
			<RnpDesktopPlayer
				{currentTrack}
				{playlist}
				{currentIndex}
				{isPlaying}
				{playMode}
				{progress}
				{duration}
				{preciseTime}
				{volume}
				{isMuted}
				{rnpTintRgb}
				{useTtml}
				{ttmlLoading}
				{ttmlLines}
				{lrcGroups}
				{activeLineIndex}
				{hasAnyTranslation}
				{hasAnyRoman}
				bind:showTranslation
				bind:showRoman
				onTogglePlay={handleTogglePlay}
				onPrev={handlePrev}
				onNext={handleNext}
				onCycleMode={handleCycleMode}
				onSeekPercent={handleSeekPercent}
				onSeekTime={handleSeekTime}
				onVolumeChange={handleVolumeChange}
				onToggleMute={handleToggleMute}
				onSelectTrack={handleSelectTrack}
			/>

			<!-- Mobile (< lg): 1:1 MeiloX Apple Music Portrait Player -->
			<MeiloXMobilePlayer
				{currentTrack}
				{playlist}
				{currentIndex}
				{isPlaying}
				{playMode}
				{progress}
				{duration}
				{preciseTime}
				{volume}
				{isMuted}
				{accentRgb}
				{useTtml}
				{ttmlLoading}
				{ttmlLines}
				{lrcGroups}
				{activeLineIndex}
				{hasAnyTranslation}
				{hasAnyRoman}
				bind:showTranslation
				bind:showRoman
				onTogglePlay={handleTogglePlay}
				onPrev={handlePrev}
				onNext={handleNext}
				onCycleMode={handleCycleMode}
				onSeekPercent={handleSeekPercent}
				onSeekTime={handleSeekTime}
				onVolumeChange={handleVolumeChange}
				onToggleMute={handleToggleMute}
				onSelectTrack={handleSelectTrack}
			/>
		{/if}
	</div>
</div>
