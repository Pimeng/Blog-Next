<script lang="ts">
	import EqualizerBars from "./EqualizerBars.svelte";
	import MeiloXLyricsView, {
		type LrcDisplayGroup,
	} from "./MeiloXLyricsView.svelte";
	import {
		formatElapsedTime,
		formatRemainingTime,
	} from "./meilox-motion";
	import type { Track } from "./music-types";
	import type { TtmlLine } from "./ttml-parser";

	export let currentTrack: Track | null = null;
	export let playlist: Track[] = [];
	export let currentIndex = 0;
	export let isPlaying = false;
	export let playMode = 0;
	export let progress = 0;
	export let duration = 0;
	export let preciseTime = 0;
	export let volume = 0.7;
	export let isMuted = false;
	export let rnpTintRgb: [number, number, number] = [242, 224, 210];

	export let useTtml = false;
	export let ttmlLoading = false;
	export let ttmlLines: TtmlLine[] = [];
	export let lrcGroups: LrcDisplayGroup[] = [];
	export let activeLineIndex = -1;
	export let hasAnyTranslation = false;
	export let hasAnyRoman = false;
	export let showTranslation = true;
	export let showRoman = true;

	export let onTogglePlay: () => void;
	export let onPrev: () => void;
	export let onNext: () => void;
	export let onCycleMode: () => void;
	export let onSeekPercent: (pct: number) => void;
	export let onSeekTime: (time: number) => void;
	export let onVolumeChange: (val: number) => void;
	export let onToggleMute: () => void;
	export let onSelectTrack: (idx: number) => void;

	// RNP-Next specific UI states
	let isVinylMode = false; // Click cover or toggle in ··· menu (matches screenshot1 square & screenshot2 circle!)
	let enableBlur = true;
	let liked = false;
	let moreOpen = false;
	let playlistOpen = false;
	let searchQuery = "";

	// Scrubbing & Volume pointer capture
	let scrubbing = false;
	let scrubFraction: number | null = null;
	let scrubEl: HTMLDivElement | undefined;
	let volDragging = false;
	let volEl: HTMLDivElement | undefined;

	function computeFraction(el: HTMLElement, clientX: number): number {
		const rect = el.getBoundingClientRect();
		if (rect.width <= 0) return 0;
		return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
	}

	function onScrubDown(e: PointerEvent) {
		if (!scrubEl) return;
		scrubEl.setPointerCapture(e.pointerId);
		scrubbing = true;
		scrubFraction = computeFraction(scrubEl, e.clientX);
	}
	function onScrubMove(e: PointerEvent) {
		if (!scrubbing || !scrubEl) return;
		scrubFraction = computeFraction(scrubEl, e.clientX);
	}
	function onScrubUp(e: PointerEvent) {
		if (!scrubbing || !scrubEl) return;
		const pct = computeFraction(scrubEl, e.clientX);
		scrubbing = false;
		scrubFraction = null;
		try {
			scrubEl.releasePointerCapture(e.pointerId);
		} catch {
			// ignore
		}
		onSeekPercent(pct);
	}

	function onVolDown(e: PointerEvent) {
		if (!volEl) return;
		volEl.setPointerCapture(e.pointerId);
		volDragging = true;
		onVolumeChange(computeFraction(volEl, e.clientX));
	}
	function onVolMove(e: PointerEvent) {
		if (!volDragging || !volEl) return;
		onVolumeChange(computeFraction(volEl, e.clientX));
	}
	function onVolUp(e: PointerEvent) {
		if (!volDragging || !volEl) return;
		volDragging = false;
		try {
			volEl.releasePointerCapture(e.pointerId);
		} catch {
			// ignore
		}
	}

	$: tintCss = `--rnp-ink-rgb: ${rnpTintRgb[0]}, ${rnpTintRgb[1]}, ${rnpTintRgb[2]}; --lyric-ink-rgb: ${rnpTintRgb[0]}, ${rnpTintRgb[1]}, ${rnpTintRgb[2]};`;
	$: displayFraction =
		scrubFraction !== null
			? scrubFraction
			: Math.max(0, Math.min(1, progress / 100));
	$: displayTime =
		scrubFraction !== null && duration > 0
			? scrubFraction * duration
			: preciseTime;
	$: elapsedLabel = formatElapsedTime(displayTime);
	$: remainingLabel = formatRemainingTime(displayTime, duration);
	$: effectiveVol = isMuted ? 0 : volume;
	$: playModeLabel =
		playMode === 1 ? "单曲循环" : playMode === 2 ? "随机播放" : "列表循环";
	$: qualityText = useTtml
		? "AMLL 逐字"
		: ttmlLoading
			? "匹配逐字"
			: "标准音质";

	$: filteredPlaylist = (() => {
		const q = searchQuery.trim().toLowerCase();
		return playlist
			.map((track, idx) => ({ track, idx }))
			.filter(({ track }) => {
				if (!q) return true;
				return (
					track.name.toLowerCase().includes(q) ||
					track.artist.toLowerCase().includes(q)
				);
			});
	})();
</script>

<!-- 1:1 Refined Now Playing Netease Next Desktop Stage -->
<div
	style={tintCss}
	class="rnp-desktop hidden lg:grid grid-cols-[minmax(380px,44%)_minmax(0,56%)] items-center w-full max-w-[1440px] mx-auto h-[calc(100dvh-61px)] px-10 xl:px-16 relative"
>
	<!-- LEFT COLUMN (44%): Exact RNP-Next Cover + Title + Artist/Album + Progress + 5-Icon Controls + Volume -->
	<section class="flex flex-col items-center justify-center h-full pr-6 xl:pr-12">
		<div class="w-full max-w-[340px] xl:max-w-[372px] flex flex-col">
			<!-- Cover Artwork (Square 16px radius OR Circular Vinyl toggle, with bottom-right Heart button) -->
			<div class="relative w-full aspect-square mb-6 group">
				<button
					type="button"
					on:click={() => (isVinylMode = !isVinylMode)}
					title={isVinylMode ? "切换方形封面" : "切换圆形黑胶封面"}
					class="rnp-cover-box w-full h-full overflow-hidden block cursor-pointer"
					class:is-vinyl={isVinylMode}
					class:is-spinning={isVinylMode && isPlaying}
				>
					{#if currentTrack?.pic}
						{#key currentTrack.pic}
							<img
								src={currentTrack.pic}
								alt={currentTrack.name}
								class="rnp-cover-img w-full h-full object-cover"
							/>
						{/key}
					{:else}
						<div class="w-full h-full flex items-center justify-center bg-white/10 text-white/35">
							<svg class="w-20 h-20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
						</div>
					{/if}
				</button>

				<!-- Bottom-right Floating Heart Button (exact screenshot1 & screenshot2) -->
				<button
					type="button"
					on:click={() => (liked = !liked)}
					aria-label={liked ? "取消喜欢" : "喜欢这首歌"}
					class="rnp-heart-btn absolute right-3.5 bottom-3.5 w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-transform duration-200 active:scale-90"
				>
					<svg
						class="w-5 h-5 transition-all duration-200"
						viewBox="0 0 24 24"
						fill={liked ? "#ff3b5c" : "none"}
						stroke={liked ? "#ff3b5c" : "rgba(255,255,255,0.88)"}
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
					</svg>
				</button>
			</div>

			<!-- Large Bold Tinted Title (exact RNP styles.scss: clamp(32px, 4vh, 46px), font-weight 700) -->
			<h1 class="rnp-title truncate mb-2.5">
				{currentTrack?.name || "未在播放"}
			</h1>

			<!-- Artist & Playlist Metadata Row + Circular ··· Button -->
			<div class="flex items-center justify-between gap-3 mb-5 relative">
				<div class="min-w-0 flex-1 space-y-1">
					<div class="rnp-meta-row flex items-center gap-2 text-[13px] truncate">
						<svg class="w-3.5 h-3.5 shrink-0 opacity-65" viewBox="0 0 24 24" fill="currentColor">
							<path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm0 2c-3.33 0-8 1.67-8 5v1h16v-1c0-3.33-4.67-5-8-5z"/>
						</svg>
						<span class="truncate">{currentTrack?.artist || "未知歌手"}</span>
					</div>
					<div class="rnp-meta-row flex items-center gap-2 text-[13px] truncate">
						<svg class="w-3.5 h-3.5 shrink-0 opacity-65" viewBox="0 0 24 24" fill="currentColor">
							<path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 13a3 3 0 1 1 3-3 3 3 0 0 1-3 3z"/>
						</svg>
						<span class="truncate">茶馆预设歌单 · #{currentIndex + 1}/{playlist.length}</span>
					</div>
				</div>

				<!-- Circular ··· More Settings Button (exact screenshot1 & screenshot2) -->
				<div class="relative shrink-0">
					<button
						type="button"
						on:click={() => (moreOpen = !moreOpen)}
						aria-label="更多显示设置"
						class="rnp-more-btn w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-all"
					>
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
							<circle cx="5" cy="12" r="2" />
							<circle cx="12" cy="12" r="2" />
							<circle cx="19" cy="12" r="2" />
						</svg>
					</button>

					{#if moreOpen}
						<div class="rnp-popover absolute right-0 bottom-10 w-48 rounded-2xl p-2 text-xs z-30 space-y-1">
							<button
								type="button"
								on:click={() => {
									isVinylMode = !isVinylMode;
									moreOpen = false;
								}}
								class="rnp-pop-item w-full px-3 py-2 rounded-xl flex items-center justify-between cursor-pointer"
							>
								<span>圆形唱片封面</span>
								<span class="font-mono opacity-75">{isVinylMode ? "开" : "关"}</span>
							</button>
							<button
								type="button"
								on:click={() => {
									enableBlur = !enableBlur;
									moreOpen = false;
								}}
								class="rnp-pop-item w-full px-3 py-2 rounded-xl flex items-center justify-between cursor-pointer"
							>
								<span>歌词景深模糊</span>
								<span class="font-mono opacity-75">{enableBlur ? "开" : "关"}</span>
							</button>
							{#if hasAnyTranslation}
								<button
									type="button"
									on:click={() => (showTranslation = !showTranslation)}
									class="rnp-pop-item w-full px-3 py-2 rounded-xl flex items-center justify-between cursor-pointer"
								>
									<span>显示翻译歌词</span>
									<span class="font-mono opacity-75">{showTranslation ? "开" : "关"}</span>
								</button>
							{/if}
							{#if hasAnyRoman}
								<button
									type="button"
									on:click={() => (showRoman = !showRoman)}
									class="rnp-pop-item w-full px-3 py-2 rounded-xl flex items-center justify-between cursor-pointer"
								>
									<span>显示音译 / 罗马音</span>
									<span class="font-mono opacity-75">{showRoman ? "开" : "关"}</span>
								</button>
							{/if}
						</div>
					{/if}
				</div>
			</div>

			<!-- RNP Progress Slider + Elapsed / Quality Pill / -Remaining -->
			<div class="mb-5">
				<div
					bind:this={scrubEl}
					role="slider"
					tabindex="0"
					aria-label="播放进度"
					aria-valuemin="0"
					aria-valuemax="100"
					aria-valuenow={Math.round(displayFraction * 100)}
					on:pointerdown={onScrubDown}
					on:pointermove={onScrubMove}
					on:pointerup={onScrubUp}
					on:pointercancel={onScrubUp}
					class="rnp-rail-hit w-full h-5 flex items-center cursor-pointer touch-none select-none"
					class:is-pressed={scrubbing}
				>
					<div class="rnp-rail w-full">
						<div class="rnp-rail-fill" style="width: {(displayFraction * 100).toFixed(2)}%;"></div>
					</div>
				</div>

				<div class="flex items-center justify-between mt-1.5 text-[12px] font-mono">
					<span class="rnp-time">{elapsedLabel}</span>
					<span class="rnp-badge px-2.5 py-0.5 rounded-md text-[11px] font-sans font-medium inline-flex items-center gap-1">
						<svg class="w-3 h-3 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M2 12h3l2-6 4 12 3-9 2 3h6"/></svg>
						<span>{qualityText}</span>
					</span>
					<span class="rnp-time">{remainingLabel}</span>
				</div>
			</div>

			<!-- Exact RNP 5-Button Transport Row (pure tinted glyphs, NO circle around play/pause) -->
			<div class="flex items-center justify-between px-3 mb-6">
				<button
					type="button"
					on:click={onCycleMode}
					aria-label={`播放模式：${playModeLabel}`}
					title={playModeLabel}
					class="rnp-ctrl-btn w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
				>
					{#if playMode === 1}
						<svg class="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/></svg>
					{:else if playMode === 2}
						<svg class="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>
					{:else}
						<svg class="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
					{/if}
				</button>

				<button
					type="button"
					on:click={onPrev}
					aria-label="上一曲"
					class="rnp-ctrl-btn w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
				>
					<svg class="w-6 h-6" viewBox="0 0 28 18" fill="currentColor">
						<path d="M13.2 2.4a1.2 1.2 0 0 0-1.8-1L1.8 7.9a1.3 1.3 0 0 0 0 2.2l9.6 6.5a1.2 1.2 0 0 0 1.8-1V2.4zm13.2 0a1.2 1.2 0 0 0-1.8-1L15 7.9a1.3 1.3 0 0 0 0 2.2l9.6 6.5a1.2 1.2 0 0 0 1.8-1V2.4z"/>
					</svg>
				</button>

				<button
					type="button"
					on:click={onTogglePlay}
					aria-label={isPlaying ? "暂停" : "播放"}
					class="rnp-play-glyph w-12 h-12 rounded-full flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
				>
					{#if isPlaying}
						<svg class="w-8 h-8" viewBox="0 0 24 24" fill="currentColor">
							<rect x="5.5" y="3.5" width="4.6" height="17" rx="1.6" />
							<rect x="13.9" y="3.5" width="4.6" height="17" rx="1.6" />
						</svg>
					{:else}
						<svg class="w-8 h-8 translate-x-0.5" viewBox="0 0 24 24" fill="currentColor">
							<path d="M6.8 4.2a1.6 1.6 0 0 1 2.4-1.38l11.6 6.8a1.6 1.6 0 0 1 0 2.76l-11.6 6.8A1.6 1.6 0 0 1 6.8 17.8V4.2z"/>
						</svg>
					{/if}
				</button>

				<button
					type="button"
					on:click={onNext}
					aria-label="下一曲"
					class="rnp-ctrl-btn w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
				>
					<svg class="w-6 h-6" viewBox="0 0 28 18" fill="currentColor">
						<path d="M1.6 2.4a1.2 1.2 0 0 1 1.8-1L13 7.9a1.3 1.3 0 0 1 0 2.2l-9.6 6.5a1.2 1.2 0 0 1-1.8-1V2.4zm13.2 0a1.2 1.2 0 0 1 1.8-1l9.6 6.5a1.3 1.3 0 0 1 0 2.2l-9.6 6.5a1.2 1.2 0 0 1-1.8-1V2.4z"/>
					</svg>
				</button>

				<button
					type="button"
					on:click={() => (playlistOpen = !playlistOpen)}
					aria-label="打开预设歌单"
					title={`预设歌单 (${playlist.length})`}
					class="rnp-ctrl-btn w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
					class:is-active={playlistOpen}
				>
					<svg class="w-[19px] h-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
						<line x1="4" y1="6" x2="18" y2="6" />
						<line x1="4" y1="12" x2="14" y2="12" />
						<line x1="4" y1="18" x2="11" y2="18" />
						<path d="M16 14l4 2.5-4 2.5v-5z" fill="currentColor" stroke="none" />
					</svg>
				</button>
			</div>

			<!-- RNP Volume Rail (exact screenshot1 & screenshot2) -->
			<div class="flex items-center gap-3 px-1">
				<button
					type="button"
					on:click={onToggleMute}
					aria-label={isMuted ? "取消静音" : "静音"}
					class="rnp-vol-icon cursor-pointer shrink-0"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M11 5L6 9H2v6h4l5 4V5z"/></svg>
				</button>

				<div
					bind:this={volEl}
					role="slider"
					tabindex="0"
					aria-label="音量"
					aria-valuemin="0"
					aria-valuemax="100"
					aria-valuenow={Math.round(effectiveVol * 100)}
					on:pointerdown={onVolDown}
					on:pointermove={onVolMove}
					on:pointerup={onVolUp}
					on:pointercancel={onVolUp}
					class="rnp-rail-hit rnp-vol-hit flex-1 h-4 flex items-center cursor-pointer touch-none select-none"
					class:is-pressed={volDragging}
				>
					<div class="rnp-rail w-full">
						<div class="rnp-rail-fill" style="width: {(effectiveVol * 100).toFixed(1)}%;"></div>
					</div>
				</div>

				<svg class="rnp-vol-icon w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
					<path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" stroke="none" />
					<path d="M15.5 8.5a5 5 0 0 1 0 7" />
					<path d="M18.8 5.5a9.5 9.5 0 0 1 0 13" />
				</svg>
			</div>
		</div>
	</section>

	<!-- RIGHT COLUMN (56%): Pure Full-Height RNP Lyrics + Hover-Revealed Vertical Switcher -->
	<section class="rnp-lyric-stage relative h-full min-h-0 flex flex-col justify-center">
		<div class="h-full min-h-0">
			<MeiloXLyricsView
				{useTtml}
				{ttmlLoading}
				{ttmlLines}
				{lrcGroups}
				{activeLineIndex}
				{preciseTime}
				{showTranslation}
				{showRoman}
				{enableBlur}
				variant="rnp"
				compact={false}
				onSeekTime={onSeekTime}
			/>
		</div>

		<!-- Exact RNP `.rnp-lyrics-switch`: vertical right-edge buttons revealed on hover -->
		<div class="rnp-lyrics-switch absolute right-0 bottom-8 flex flex-col gap-1.5 z-20">
			{#if hasAnyTranslation}
				<button
					type="button"
					on:click={() => (showTranslation = !showTranslation)}
					class="rnp-switch-btn cursor-pointer"
					class:is-on={showTranslation}
					title="切换翻译"
				>
					译
				</button>
			{/if}
			{#if hasAnyRoman}
				<button
					type="button"
					on:click={() => (showRoman = !showRoman)}
					class="rnp-switch-btn cursor-pointer"
					class:is-on={showRoman}
					title="切换音译"
				>
					音
				</button>
			{/if}
		</div>
	</section>

	<!-- Slide-Over Frosted Preset Playlist Drawer -->
	<div
		class="rnp-drawer-overlay fixed inset-0 z-40 transition-opacity duration-250"
		class:is-open={playlistOpen}
		aria-hidden={!playlistOpen}
	>
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="absolute inset-0 bg-black/35 backdrop-blur-sm"
			on:click={() => (playlistOpen = false)}
		></div>

		<aside
			class="rnp-drawer-panel absolute top-[60px] right-0 bottom-0 w-[380px] max-w-[90vw] flex flex-col"
			aria-label="预设歌单"
		>
			<div class="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
				<div>
					<h2 class="text-sm font-bold rnp-tint-text">预设歌单</h2>
					<p class="text-xs opacity-55 rnp-tint-text mt-0.5">共 {playlist.length} 首曲目</p>
				</div>
				<button
					type="button"
					on:click={() => (playlistOpen = false)}
					aria-label="关闭歌单"
					class="w-8 h-8 rounded-full flex items-center justify-center rnp-tint-text hover:bg-white/10 cursor-pointer"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
				</button>
			</div>

			<div class="p-3.5 border-b border-white/10 shrink-0">
				<input
					type="search"
					bind:value={searchQuery}
					placeholder="搜索歌曲或歌手…"
					class="w-full h-9 px-3.5 rounded-xl bg-white/10 border border-white/14 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-white/35"
				/>
			</div>

			<div class="flex-1 overflow-y-auto divide-y divide-white/8">
				{#each filteredPlaylist as { track, idx } (idx)}
					<button
						type="button"
						on:click={() => onSelectTrack(idx)}
						class="w-full px-4 py-2.5 flex items-center gap-3 text-left hover:bg-white/10 transition-colors cursor-pointer {idx === currentIndex ? 'bg-white/14' : ''}"
					>
						<div class="w-6 text-center shrink-0">
							{#if idx === currentIndex && isPlaying}
								<EqualizerBars paused={false} containerClass="h-3 w-3.5 gap-[2px] mx-auto" />
							{:else}
								<span class="font-mono text-xs {idx === currentIndex ? 'rnp-tint-text font-bold' : 'text-white/40'}">
									{idx + 1}
								</span>
							{/if}
						</div>
						<div class="w-10 h-10 rounded-lg overflow-hidden bg-white/10 shrink-0">
							{#if track.pic}
								<img src={track.pic} alt={track.name} loading="lazy" class="w-full h-full object-cover" />
							{/if}
						</div>
						<div class="flex-1 min-w-0">
							<div class="text-xs font-semibold truncate {idx === currentIndex ? 'rnp-tint-text' : 'text-white/90'}">
								{track.name}
							</div>
							<div class="text-[0.7rem] text-white/50 truncate mt-0.5">{track.artist}</div>
						</div>
					</button>
				{/each}
			</div>
		</aside>
	</div>
</div>

<style>
	.rnp-tint-text {
		color: rgb(var(--rnp-ink-rgb, 242, 224, 210));
	}

	.rnp-cover-box {
		border-radius: 16px;
		box-shadow: 0 22px 54px -14px rgba(0, 0, 0, 0.55);
		transition:
			border-radius 0.5s cubic-bezier(0.22, 1, 0.36, 1),
			transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.rnp-cover-box.is-vinyl {
		border-radius: 9999px;
	}

	.rnp-cover-box.is-spinning .rnp-cover-img {
		animation: rnpVinylSpin 28s linear infinite;
	}

	@keyframes rnpVinylSpin {
		to {
			transform: rotate(360deg);
		}
	}

	.rnp-heart-btn {
		background: rgba(24, 24, 28, 0.42);
		border: 1px solid rgba(255, 255, 255, 0.14);
		backdrop-filter: blur(16px);
		-webkit-backdrop-filter: blur(16px);
		box-shadow: 0 8px 20px -6px rgba(0, 0, 0, 0.45);
	}

	.rnp-heart-btn:hover {
		background: rgba(24, 24, 28, 0.58);
		transform: scale(1.06);
	}

	.rnp-title {
		font-size: clamp(28px, 3.6vh, 42px);
		font-weight: 700;
		line-height: 1.18;
		letter-spacing: -0.015em;
		color: rgb(var(--rnp-ink-rgb, 242, 224, 210));
	}

	.rnp-meta-row {
		color: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.52);
	}

	.rnp-more-btn {
		background: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.14);
		color: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.85);
	}

	.rnp-more-btn:hover {
		background: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.24);
	}

	.rnp-popover {
		background: rgba(18, 18, 24, 0.82);
		border: 1px solid rgba(255, 255, 255, 0.14);
		backdrop-filter: blur(24px);
		-webkit-backdrop-filter: blur(24px);
		box-shadow: 0 18px 42px -12px rgba(0, 0, 0, 0.65);
		color: rgb(var(--rnp-ink-rgb, 242, 224, 210));
	}

	.rnp-pop-item:hover {
		background: rgba(255, 255, 255, 0.1);
	}

	/* RNP Progress & Volume Rails */
	.rnp-rail {
		height: 6px;
		border-radius: 9999px;
		background: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.22);
		overflow: hidden;
		transition:
			height 0.24s cubic-bezier(0.34, 1.4, 0.64, 1),
			transform 0.24s ease;
	}

	.rnp-vol-hit .rnp-rail {
		height: 5px;
	}

	.rnp-rail-hit.is-pressed .rnp-rail,
	.rnp-rail-hit:hover .rnp-rail {
		height: 8px;
	}

	.rnp-rail-fill {
		height: 100%;
		border-radius: 9999px;
		background: rgb(var(--rnp-ink-rgb, 242, 224, 210));
	}

	.rnp-time {
		color: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.62);
	}

	.rnp-badge {
		background: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.18);
		color: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.88);
	}

	.rnp-ctrl-btn {
		color: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.86);
		transition:
			color 0.18s ease,
			transform 0.18s ease,
			background-color 0.18s ease;
	}

	.rnp-ctrl-btn:hover {
		color: rgb(var(--rnp-ink-rgb, 242, 224, 210));
		background: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.12);
	}

	.rnp-ctrl-btn.is-active {
		background: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.2);
	}

	.rnp-play-glyph {
		color: rgb(var(--rnp-ink-rgb, 242, 224, 210));
	}

	.rnp-vol-icon {
		color: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.72);
	}

	/* Exact RNP hover-revealed vertical lyrics switch */
	.rnp-lyrics-switch {
		opacity: 0;
		transition: opacity 0.25s ease;
	}

	.rnp-lyric-stage:hover .rnp-lyrics-switch {
		opacity: 1;
	}

	.rnp-switch-btn {
		width: 24px;
		height: 24px;
		border-radius: 6px;
		font-size: 12px;
		font-weight: 600;
		background: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.22);
		color: rgba(15, 16, 22, 0.85);
		transition: background-color 0.2s ease;
	}

	.rnp-switch-btn.is-on {
		background: rgba(var(--rnp-ink-rgb, 242, 224, 210), 0.82);
	}

	/* Slide-over Playlist Drawer */
	.rnp-drawer-overlay {
		opacity: 0;
		pointer-events: none;
	}

	.rnp-drawer-overlay.is-open {
		opacity: 1;
		pointer-events: auto;
	}

	.rnp-drawer-panel {
		background: rgba(16, 17, 24, 0.78);
		border-left: 1px solid rgba(255, 255, 255, 0.14);
		backdrop-filter: blur(30px) saturate(1.6);
		-webkit-backdrop-filter: blur(30px) saturate(1.6);
		transform: translate3d(100%, 0, 0);
		transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.rnp-drawer-overlay.is-open .rnp-drawer-panel {
		transform: translate3d(0, 0, 0);
	}
</style>
