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
		title={currentTrack ? `${currentTrack.name} - ${currentTrack.artist}` : "茶馆音乐"}
		class="h-9 px-2.5 rounded-lg border border-transparent hover:border-[var(--border)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors flex items-center gap-1.5 cursor-pointer"
		class:text-[var(--accent)]={isPlaying}
	>
		<span class="relative flex items-center justify-center w-4 h-4">
			{#if isPlaying}
				<span class="flex items-end gap-[2px] h-3.5">
					<span class="w-[2px] bg-[var(--accent)] rounded-full animate-eq-1"></span>
					<span class="w-[2px] bg-[var(--accent)] rounded-full animate-eq-2"></span>
					<span class="w-[2px] bg-[var(--accent)] rounded-full animate-eq-3"></span>
				</span>
			{:else}
				<svg
					class="w-4 h-4"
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
			{/if}
		</span>
		{#if isPlaying && currentTrack}
			<span class="hidden lg:inline max-w-[110px] truncate text-xs font-medium">
				{currentTrack.name}
			</span>
		{/if}
	</button>

	{#if open}
		<div
			class="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-md)] p-4 z-50"
		>
			<div class="flex items-center justify-between mb-3">
				<span class="text-xs font-bold text-[var(--ink)]">音乐播放</span>
				<button
					type="button"
					on:click={() => (showList = !showList)}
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
				<div class="max-h-60 overflow-y-auto space-y-1 pr-1">
					{#each playlist as song, idx}
						<button
							type="button"
							on:click={() => handlePlayIndex(idx)}
							class="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer"
							class:bg-[var(--accent-soft)]={idx === currentIndex}
							class:text-[var(--accent)]={idx === currentIndex}
							class:hover:bg-[var(--bg-subtle)]={idx !== currentIndex}
						>
							<span class="truncate font-medium">{song.name}</span>
							<span class="shrink-0 text-[0.7rem] text-[var(--ink-muted)] max-w-[90px] truncate">
								{song.artist}
							</span>
						</button>
					{/each}
				</div>
			{:else}
				<div class="flex items-center gap-3 mb-3">
					<div class="w-12 h-12 rounded-xl overflow-hidden bg-[var(--bg-subtle)] border border-[var(--border)] shrink-0">
						{#if currentTrack?.pic}
							<img
								src={currentTrack.pic}
								alt={currentTrack.name}
								class="w-full h-full object-cover"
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
					</div>
					<div class="min-w-0 flex-1">
						<p class="text-sm font-semibold text-[var(--ink)] truncate">
							{currentTrack?.name || "未在播放"}
						</p>
						<p class="text-xs text-[var(--ink-muted)] truncate">
							{currentTrack?.artist || "点击播放收听歌单"}
						</p>
					</div>
				</div>

				{#if activeLyric}
					<p class="text-xs text-[var(--accent)] truncate mb-2.5 bg-[var(--bg-subtle)] px-2.5 py-1.5 rounded-lg">
						{activeLyric}
					</p>
				{/if}

				<!-- Progress Bar -->
				<div class="mb-3">
					<button
						type="button"
						aria-label="播放进度"
						on:click={handleSeek}
						class="w-full h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden cursor-pointer block"
					>
						<span
							class="block h-full bg-[var(--accent)] rounded-full transition-[width] duration-150"
							style="width: {progress}%"
						></span>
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
							aria-label="上一首"
							class="w-8 h-8 rounded-lg hover:bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--ink-secondary)] cursor-pointer"
						>
							<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
								<path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"></path>
							</svg>
						</button>
						<button
							type="button"
							on:click={handleTogglePlay}
							aria-label={isPlaying ? "暂停" : "播放"}
							class="w-9 h-9 rounded-full bg-[var(--accent)] text-white dark:text-[#0e1613] flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer"
						>
							{#if isPlaying}
								<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
									<path d="M6 5h4v14H6zm8 0h4v14h-4z"></path>
								</svg>
							{:else}
								<svg class="w-4 h-4 translate-x-[1px]" viewBox="0 0 24 24" fill="currentColor">
									<path d="M8 5v14l11-7z"></path>
								</svg>
							{/if}
						</button>
						<button
							type="button"
							on:click={handleNext}
							aria-label="下一首"
							class="w-8 h-8 rounded-lg hover:bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--ink-secondary)] cursor-pointer"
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
							aria-label="音量"
							class="w-16 accent-[var(--accent)] cursor-pointer"
						/>
					</div>
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	@keyframes eqBar {
		0%,
		100% {
			height: 30%;
		}
		50% {
			height: 100%;
		}
	}

	.animate-eq-1 {
		animation: eqBar 0.75s ease-in-out infinite;
	}
	.animate-eq-2 {
		animation: eqBar 0.6s ease-in-out 0.15s infinite;
	}
	.animate-eq-3 {
		animation: eqBar 0.85s ease-in-out 0.3s infinite;
	}
</style>
