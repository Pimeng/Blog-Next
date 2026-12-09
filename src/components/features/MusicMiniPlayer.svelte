<script lang="ts">
	import { onDestroy, onMount } from "svelte";

	interface Track {
		name: string;
		artist: string;
		url: string;
		pic?: string;
		lrc?: string;
	}

	interface LyricLine {
		time: number;
		text: string;
	}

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

	function getApi() {
		return (window as any).__fireflyMusic;
	}

	function syncFromApi() {
		const api = getApi();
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
		const api = getApi();
		if (open && api && !initialized) {
			api.init();
		}
	}

	function handleTogglePlay() {
		const api = getApi();
		if (!api) return;
		if (!initialized) {
			api.init().then(() => {
				setTimeout(() => api.togglePlay(), 250);
			});
			return;
		}
		api.togglePlay();
	}

	function handlePrev() {
		getApi()?.playPrev();
	}

	function handleNext() {
		getApi()?.playNext();
	}

	function handlePlayIndex(idx: number) {
		getApi()?.playTrackByIndex(idx);
	}

	function handleSeek(e: MouseEvent) {
		const target = e.currentTarget as HTMLElement;
		const rect = target.getBoundingClientRect();
		const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
		getApi()?.seek(pct);
	}

	function handleVolumeChange(e: Event) {
		const val = Number.parseFloat((e.target as HTMLInputElement).value);
		getApi()?.setVolume(val);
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

	const onInit = () => syncFromApi();
	const onTrack = () => syncFromApi();
	const onPlayState = (e: Event) => {
		isPlaying = (e as CustomEvent).detail?.isPlaying ?? false;
	};
	const onTime = (e: Event) => {
		const d = (e as CustomEvent).detail;
		if (!d) return;
		progress = d.progress || 0;
		currentTimeStr = d.currentTimeStr || "0:00";
		durationStr = d.durationStr || "0:00";
	};
	const onLyrics = (e: Event) => {
		lyrics = (e as CustomEvent).detail?.lyrics || [];
		currentLrcIndex = -1;
	};
	const onLrcIndex = (e: Event) => {
		currentLrcIndex = (e as CustomEvent).detail?.index ?? -1;
	};
	const onVolume = (e: Event) => {
		const d = (e as CustomEvent).detail;
		if (!d) return;
		volume = d.volume ?? volume;
		isMuted = d.isMuted ?? isMuted;
	};
	const onError = (e: Event) => {
		errorMsg = (e as CustomEvent).detail?.message || "加载失败";
	};

	onMount(() => {
		syncFromApi();
		window.addEventListener("fm:init", onInit);
		window.addEventListener("fm:track", onTrack);
		window.addEventListener("fm:play-state", onPlayState);
		window.addEventListener("fm:time", onTime);
		window.addEventListener("fm:lyrics", onLyrics);
		window.addEventListener("fm:lrc-index", onLrcIndex);
		window.addEventListener("fm:volume", onVolume);
		window.addEventListener("fm:error", onError);
		document.addEventListener("click", handleOutsideClick);
		window.addEventListener("keydown", handleKeydown);
	});

	onDestroy(() => {
		if (typeof window === "undefined") return;
		window.removeEventListener("fm:init", onInit);
		window.removeEventListener("fm:track", onTrack);
		window.removeEventListener("fm:play-state", onPlayState);
		window.removeEventListener("fm:time", onTime);
		window.removeEventListener("fm:lyrics", onLyrics);
		window.removeEventListener("fm:lrc-index", onLrcIndex);
		window.removeEventListener("fm:volume", onVolume);
		window.removeEventListener("fm:error", onError);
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
				class="tea-icon-layer flex items-end justify-center gap-[2px] h-3.5 w-3.5"
				class:is-shown={isPlaying}
				aria-hidden={!isPlaying}
			>
				<span class="tea-eq-bar tea-eq-1" class:is-paused={!isPlaying}></span>
				<span class="tea-eq-bar tea-eq-2" class:is-paused={!isPlaying}></span>
				<span class="tea-eq-bar tea-eq-3" class:is-paused={!isPlaying}></span>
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
		<div class="flex items-center justify-between mb-3">
			<span class="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
				<span>音乐播放</span>
				{#if isPlaying}
					<span class="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse"></span>
				{/if}
			</span>
			<button
				type="button"
				on:click={() => (showList = !showList)}
				tabindex={open ? 0 : -1}
				class="text-xs text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
			>
				{showList ? "返回播放" : `歌单 (${playlist.length})`}
			</button>
		</div>

		{#if errorMsg && playlist.length === 0}
			<p class="text-xs text-[var(--ink-muted)] py-4 text-center">{errorMsg}</p>
		{:else if !initialized && playlist.length === 0}
			<div class="flex items-center justify-center gap-2 py-6 text-xs text-[var(--ink-muted)]">
				<span class="w-4 h-4 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin"></span>
				<span>正在加载歌单…</span>
			</div>
		{:else if showList}
			<div class="tea-view-enter max-h-60 overflow-y-auto space-y-1 pr-1">
				{#each playlist as song, idx}
					<button
						type="button"
						on:click={() => handlePlayIndex(idx)}
						tabindex={open ? 0 : -1}
						class="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-[background-color,color,transform] duration-150 active:scale-[0.99] cursor-pointer"
						class:bg-[var(--accent-soft)]={idx === currentIndex}
						class:text-[var(--accent)]={idx === currentIndex}
						class:hover:bg-[var(--bg-subtle)]={idx !== currentIndex}
					>
						<span class="flex items-center gap-2 min-w-0">
							{#if idx === currentIndex && isPlaying}
								<span class="flex items-end gap-[1.5px] h-2.5 w-2.5 shrink-0">
									<span class="tea-eq-bar tea-eq-1"></span>
									<span class="tea-eq-bar tea-eq-2"></span>
									<span class="tea-eq-bar tea-eq-3"></span>
								</span>
							{/if}
							<span class="truncate font-medium">{song.name}</span>
						</span>
						<span class="shrink-0 text-[0.7rem] text-[var(--ink-muted)] max-w-[90px] truncate">
							{song.artist}
						</span>
					</button>
				{/each}
			</div>
		{:else}
			<div class="tea-view-enter">
				<div class="flex items-center gap-3 mb-3">
					<div
						class="tea-cover-box w-12 h-12 rounded-xl overflow-hidden bg-[var(--bg-subtle)] border border-[var(--border)] shrink-0"
						class:is-playing={isPlaying}
					>
						{#key currentTrack?.pic || currentTrack?.name || "empty"}
							{#if currentTrack?.pic}
								<img
									src={currentTrack.pic}
									alt={currentTrack.name}
									class="tea-cover-img w-full h-full object-cover"
								/>
							{:else}
								<div class="w-full h-full flex items-center justify-center text-[var(--ink-muted)]">
									<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M9 18V5l12-2v13"></path>
										<circle cx="6" cy="18" r="3"></circle>
										<circle cx="18" cy="16" r="3"></circle>
									</svg>
								</div>
							{/if}
						{/key}
					</div>
					<div class="min-w-0 flex-1">
						{#key currentTrack?.name || "idle"}
							<p class="tea-track-meta text-sm font-semibold text-[var(--ink)] truncate">
								{currentTrack?.name || "未在播放"}
							</p>
							<p class="tea-track-meta text-xs text-[var(--ink-muted)] truncate">
								{currentTrack?.artist || "点击播放收听歌单"}
							</p>
						{/key}
					</div>
				</div>

				{#if activeLyric}
					<div class="mb-2.5 bg-[var(--bg-subtle)] px-2.5 py-1.5 rounded-lg overflow-hidden">
						{#key activeLyric}
							<p class="tea-lyric-line text-xs text-[var(--accent)] truncate">
								{activeLyric}
							</p>
						{/key}
					</div>
				{/if}

				<!-- Progress Bar -->
				<div class="mb-3">
					<button
						type="button"
						aria-label="播放进度"
						tabindex={open ? 0 : -1}
						on:click={handleSeek}
						class="group w-full py-1.5 -my-1.5 cursor-pointer block"
					>
						<span class="relative block w-full h-1.5 group-hover:h-2 transition-[height] duration-150 rounded-full bg-[var(--bg-subtle)]">
							<span
								class="block h-full bg-[var(--accent)] rounded-full transition-[width] duration-150 ease-linear relative"
								style="width: {progress}%"
							>
								<span
									class="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--accent)] ring-2 ring-[var(--surface)] opacity-0 scale-50 group-hover:opacity-100 group-hover:scale-100 transition-[opacity,transform] duration-150"
								></span>
							</span>
						</span>
					</button>
					<div class="flex justify-between text-[0.7rem] font-mono text-[var(--ink-muted)] mt-1">
						<span>{currentTimeStr}</span>
						<span>{durationStr}</span>
					</div>
				</div>

				<!-- Controls -->
				<div class="flex items-center justify-between gap-2">
					<div class="flex items-center gap-1">
						<button
							type="button"
							on:click={handlePrev}
							tabindex={open ? 0 : -1}
							aria-label="上一首"
							class="w-8 h-8 rounded-lg hover:bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-[transform,background-color,color] duration-150 active:scale-90 cursor-pointer"
						>
							<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
								<path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"></path>
							</svg>
						</button>
						<button
							type="button"
							on:click={handleTogglePlay}
							tabindex={open ? 0 : -1}
							aria-label={isPlaying ? "暂停" : "播放"}
							class="relative w-9 h-9 rounded-full bg-[var(--accent)] text-white dark:text-[#0e1613] flex items-center justify-center hover:brightness-105 transition-[transform,filter,box-shadow] duration-150 active:scale-92 shadow-sm cursor-pointer"
						>
							<svg
								class="tea-icon-layer w-4 h-4"
								class:is-shown={isPlaying}
								aria-hidden={!isPlaying}
								viewBox="0 0 24 24"
								fill="currentColor"
							>
								<path d="M6 5h4v14H6zm8 0h4v14h-4z"></path>
							</svg>
							<svg
								class="tea-icon-layer w-4 h-4 translate-x-[1px]"
								class:is-shown={!isPlaying}
								aria-hidden={isPlaying}
								viewBox="0 0 24 24"
								fill="currentColor"
							>
								<path d="M8 5v14l11-7z"></path>
							</svg>
						</button>
						<button
							type="button"
							on:click={handleNext}
							tabindex={open ? 0 : -1}
							aria-label="下一首"
							class="w-8 h-8 rounded-lg hover:bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-[transform,background-color,color] duration-150 active:scale-90 cursor-pointer"
						>
							<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
								<path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"></path>
							</svg>
						</button>
					</div>

					<div class="flex items-center gap-1.5">
						<svg class="w-3.5 h-3.5 text-[var(--ink-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
							{#if !isMuted && volume > 0}
								<path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
							{/if}
						</svg>
						<input
							type="range"
							min="0"
							max="1"
							step="0.05"
							value={isMuted ? 0 : volume}
							on:input={handleVolumeChange}
							tabindex={open ? 0 : -1}
							aria-label="音量"
							class="w-16 accent-[var(--accent)] cursor-pointer"
						/>
					</div>
				</div>
			</div>
		{/if}
	</div>
</div>

<style>
	/* GPU-accelerated equalizer bars (scaleY avoids layout reflow; negative delays prevent initial pop-in) */
	@keyframes eqScale {
		0%,
		100% {
			transform: scaleY(0.28);
		}
		50% {
			transform: scaleY(1);
		}
	}

	.tea-eq-bar {
		width: 2px;
		height: 100%;
		border-radius: 9999px;
		background-color: var(--accent);
		transform-origin: bottom;
		will-change: transform;
	}

	.tea-eq-1 {
		animation: eqScale 0.72s ease-in-out -0.1s infinite;
	}

	.tea-eq-2 {
		animation: eqScale 0.58s ease-in-out -0.35s infinite;
	}

	.tea-eq-3 {
		animation: eqScale 0.84s ease-in-out -0.6s infinite;
	}

	.tea-eq-bar.is-paused {
		animation-play-state: paused;
	}

	/* Crossfade + subtle scale morph between play/pause & note/eq icons */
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

	/* Smoothly expand/collapse playing track title in navbar */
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

	/* Popover panel spring reveal anchored to top-right trigger */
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

	/* Player / Playlist view switch */
	@keyframes teaMusicViewIn {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	.tea-view-enter {
		animation: teaMusicViewIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	/* Cover art subtle active glow & track switch fade */
	.tea-cover-box {
		transition:
			border-color 0.28s ease,
			box-shadow 0.28s ease,
			transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.tea-cover-box.is-playing {
		border-color: var(--accent-border);
		box-shadow: 0 0 0 3px var(--accent-soft);
	}

	@keyframes teaCoverFade {
		from {
			opacity: 0;
			transform: scale(1.06);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	.tea-cover-img {
		animation: teaCoverFade 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	@keyframes teaTextGlide {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	.tea-track-meta {
		animation: teaTextGlide 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.tea-lyric-line {
		animation: teaTextGlide 0.26s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	@media (prefers-reduced-motion: reduce) {
		.tea-eq-bar,
		.tea-view-enter,
		.tea-cover-img,
		.tea-track-meta,
		.tea-lyric-line {
			animation: none !important;
		}

		.tea-icon-layer,
		.tea-track-pill,
		.tea-music-popover,
		.tea-cover-box {
			transition: none !important;
		}
	}
</style>
