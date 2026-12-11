<script lang="ts">
	import { onDestroy, onMount } from "svelte";
	import EqualizerBars from "./music/EqualizerBars.svelte";
	import { getMusicApi, subscribeMusicEvents } from "./music/music-client";
	import type { LyricLine, Track } from "./music/music-types";
	import MusicNowPlayingView from "./music/MusicNowPlayingView.svelte";
	import MusicPlaylistView from "./music/MusicPlaylistView.svelte";

	let open = false;
	let showList = false;
	let initialized = false;
	let isPlaying = false;
	let currentTrack: Track | null = null;
	let playlist: Track[] = [];
	let currentIndex = 0;
	let progress = 0;
	let currentTimeStr = "0:00";
	let durationStr = "0:00";
	let lyrics: LyricLine[] = [];
	let currentLrcIndex = -1;
	let errorMsg: string | null = null;
	let volume = 0.7;
	let isMuted = false;

	let rootEl: HTMLDivElement;
	let unsubscribe: (() => void) | null = null;

	function syncFromApi() {
		const api = getMusicApi();
		if (!api) return;
		const st = api.getState();
		initialized = st.initialized;
		isPlaying = st.isPlaying;
		currentTrack = st.track;
		playlist = st.playlist || [];
		currentIndex = st.currentIndex || 0;
		progress = st.progress || 0;
		currentTimeStr = st.currentTimeStr || "0:00";
		durationStr = st.durationStr || "0:00";
		lyrics = st.lyrics || [];
		currentLrcIndex = st.currentLrcIndex ?? -1;
		errorMsg = st.error;
		volume = st.volume ?? 0.7;
		isMuted = st.isMuted ?? false;
	}

	function toggleOpen() {
		open = !open;
		const api = getMusicApi();
		if (open && api && !initialized) {
			void api.init();
		}
	}

	function handleTogglePlay() {
		const api = getMusicApi();
		if (!api) return;
		if (!initialized) {
			void api.init().then(() => {
				setTimeout(() => api.togglePlay(), 250);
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

	function handlePlayIndex(idx: number) {
		getMusicApi()?.playTrackByIndex(idx);
	}

	function handleSeek(e: MouseEvent) {
		const target = e.currentTarget as HTMLElement;
		const rect = target.getBoundingClientRect();
		const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
		getMusicApi()?.seek(pct);
	}

	function handleVolumeChange(e: Event) {
		const val = Number.parseFloat((e.target as HTMLInputElement).value);
		getMusicApi()?.setVolume(val);
	}

	function handleOutsideClick(e: MouseEvent) {
		if (open && rootEl && !rootEl.contains(e.target as Node)) {
			open = false;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (open && e.key === "Escape") {
			open = false;
		}
	}

	onMount(() => {
		syncFromApi();
		unsubscribe = subscribeMusicEvents({
			onInit: syncFromApi,
			onTrack: syncFromApi,
			onPlayState: (playing) => {
				isPlaying = playing;
			},
			onTime: (d) => {
				progress = d.progress || 0;
				currentTimeStr = d.currentTimeStr || "0:00";
				durationStr = d.durationStr || "0:00";
			},
			onLyrics: (d) => {
				lyrics = d.lyrics || [];
				currentLrcIndex = -1;
			},
			onLrcIndex: (idx) => {
				currentLrcIndex = idx;
			},
			onVolume: (d) => {
				volume = d.volume ?? volume;
				isMuted = d.isMuted ?? isMuted;
			},
			onError: (msg) => {
				errorMsg = msg;
			},
		});
		document.addEventListener("click", handleOutsideClick);
		window.addEventListener("keydown", handleKeydown);
	});

	onDestroy(() => {
		if (typeof window === "undefined") return;
		unsubscribe?.();
		document.removeEventListener("click", handleOutsideClick);
		window.removeEventListener("keydown", handleKeydown);
	});

	$: activeLyric =
		currentLrcIndex >= 0 && lyrics[currentLrcIndex]
			? lyrics[currentLrcIndex].text
			: "";
</script>

<div class="relative" bind:this={rootEl}>
	<button
		type="button"
		on:click={toggleOpen}
		aria-label="音乐播放器"
		aria-expanded={open}
		title={currentTrack ? `${currentTrack.name} - ${currentTrack.artist}` : "茶馆音乐"}
		class="h-9 px-2.5 rounded-lg border border-transparent hover:border-[var(--border)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-[transform,background-color,border-color,color] duration-150 active:scale-95 flex items-center cursor-pointer"
		class:text-[var(--accent)]={isPlaying}
		class:bg-[var(--bg-subtle)]={open}
		class:border-[var(--border)]={open}
	>
		<span class="relative flex items-center justify-center w-4 h-4 shrink-0">
			<span
				class="tea-icon-layer flex items-center justify-center"
				class:is-shown={isPlaying}
				aria-hidden={!isPlaying}
			>
				<EqualizerBars paused={!isPlaying} containerClass="h-3.5 w-3.5 gap-[2px]" />
			</span>
			<svg
				class="tea-icon-layer w-4 h-4"
				class:is-shown={!isPlaying}
				aria-hidden={isPlaying}
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M9 18V5l12-2v13"></path>
				<circle cx="6" cy="18" r="3"></circle>
				<circle cx="18" cy="16" r="3"></circle>
			</svg>
		</span>
		<span
			class="tea-track-pill hidden lg:inline-grid items-center"
			class:is-shown={isPlaying && Boolean(currentTrack)}
		>
			<span class="overflow-hidden">
				<span class="block pl-1.5 max-w-[116px] truncate text-xs font-medium">
					{currentTrack?.name || ""}
				</span>
			</span>
		</span>
	</button>

	<div
		data-open={open}
		aria-hidden={!open}
		class="tea-music-popover absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-md)] p-4 z-50"
	>
		<div class="flex items-center justify-between gap-2 mb-3">
			<span class="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
				<span>音乐播放</span>
				{#if isPlaying}
					<span class="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse"></span>
				{/if}
			</span>
			<div class="flex items-center gap-2.5">
				<a
					href="/music/"
					on:click={() => (open = false)}
					tabindex={open ? 0 : -1}
					class="text-xs text-[var(--accent)] hover:underline transition-colors"
				>
					音乐厅 ↗
				</a>
				<button
					type="button"
					on:click={() => (showList = !showList)}
					tabindex={open ? 0 : -1}
					class="text-xs text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
				>
					{showList ? "返回播放" : `歌单 (${playlist.length})`}
				</button>
			</div>
		</div>

		{#if errorMsg && playlist.length === 0}
			<p class="text-xs text-[var(--ink-muted)] py-4 text-center">{errorMsg}</p>
		{:else if !initialized && playlist.length === 0}
			<div class="flex items-center justify-center gap-2 py-6 text-xs text-[var(--ink-muted)]">
				<span class="w-4 h-4 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin"></span>
				<span>正在加载歌单…</span>
			</div>
		{:else if showList}
			<MusicPlaylistView
				{playlist}
				{currentIndex}
				{isPlaying}
				{open}
				onSelectTrack={handlePlayIndex}
			/>
		{:else}
			<MusicNowPlayingView
				{currentTrack}
				{isPlaying}
				{activeLyric}
				{progress}
				{currentTimeStr}
				{durationStr}
				{volume}
				{isMuted}
				{open}
				onPrev={handlePrev}
				onTogglePlay={handleTogglePlay}
				onNext={handleNext}
				onSeek={handleSeek}
				onVolumeChange={handleVolumeChange}
			/>
		{/if}
	</div>
</div>

<style>
	.tea-icon-layer {
		position: absolute;
		opacity: 0;
		transform: scale(0.68);
		pointer-events: none;
		transition:
			opacity 0.2s ease,
			transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.tea-icon-layer.is-shown {
		opacity: 1;
		transform: scale(1);
	}

	.tea-track-pill {
		grid-template-columns: 0fr;
		opacity: 0;
		transition:
			grid-template-columns 0.3s cubic-bezier(0.22, 1, 0.36, 1),
			opacity 0.22s ease;
	}

	.tea-track-pill.is-shown {
		grid-template-columns: 1fr;
		opacity: 1;
	}

	.tea-music-popover {
		transform-origin: top right;
		opacity: 0;
		transform: translateY(-8px) scale(0.95);
		visibility: hidden;
		pointer-events: none;
		transition:
			opacity 0.18s ease,
			transform 0.26s cubic-bezier(0.22, 1, 0.36, 1),
			visibility 0.18s ease;
	}

	.tea-music-popover[data-open="true"] {
		opacity: 1;
		transform: translateY(0) scale(1);
		visibility: visible;
		pointer-events: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		.tea-icon-layer,
		.tea-track-pill,
		.tea-music-popover {
			transition: none !important;
		}
	}
</style>
