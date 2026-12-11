<script lang="ts">
	import EqualizerBars from "./EqualizerBars.svelte";
	import MeiloXControls from "./MeiloXControls.svelte";
	import MeiloXLyricsView, {
		type LrcDisplayGroup,
	} from "./MeiloXLyricsView.svelte";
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
	export let accentRgb: [number, number, number] = [198, 96, 52];

	export let useTtml = false;
	export let ttmlLoading = false;
	export let ttmlLines: TtmlLine[] = [];
	export let lrcGroups: LrcDisplayGroup[] = [];
	export let activeLineIndex = -1;
	export let hasAnyTranslation = false;
	export let hasAnyRoman = false;
	export let showTranslation = true;
	export let showRoman = false;

	export let onTogglePlay: () => void;
	export let onPrev: () => void;
	export let onNext: () => void;
	export let onCycleMode: () => void;
	export let onSeekPercent: (pct: number) => void;
	export let onSeekTime: (time: number) => void;
	export let onVolumeChange: (val: number) => void;
	export let onToggleMute: () => void;
	export let onSelectTrack: (idx: number) => void;

	// Exact MeiloX AppleMusicPlayerPage enum: Artwork | Lyrics | Queue
	let page: "artwork" | "lyrics" | "queue" = "artwork";
	let liked = false;
	let searchQuery = "";

	function togglePage(target: "lyrics" | "queue") {
		page = page === target ? "artwork" : target;
	}

	$: qualityBadge = useTtml
		? "AMLL 逐字"
		: ttmlLoading
			? "匹配逐字"
			: lrcGroups.length > 0
				? "LRC 同步"
				: "";

	$: coverGlowCss = `--ml-glow-rgb: ${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]};`;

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

	$: playModeLabel =
		playMode === 1 ? "单曲循环" : playMode === 2 ? "随机播放" : "列表循环";
</script>

<!-- 1:1 MeiloX AppleMusicPlayer Portrait Layout (< lg) -->
<div
	style={coverGlowCss}
	class="lg:hidden relative w-full h-[calc(100dvh-61px)] overflow-hidden flex flex-col justify-between pb-[max(0.85rem,env(safe-area-inset-bottom))]"
>
	<!-- Exact MeiloX Top Handle: 58dp × 4dp capsule, white 30% -->
	<div class="pt-3.5 pb-1.5 flex justify-center shrink-0">
		<span class="w-[58px] h-1 rounded-full bg-white/30"></span>
	</div>

	{#if page === "artwork"}
		<!-- ARTWORK PAGE (AppleMusicDimensions: artworkInset 26dp, albumInfoInset 28dp, progressInset 26dp) -->
		<div class="flex-1 min-h-0 flex flex-col justify-between px-[26px] pt-2 pb-1">
			<!-- Centered Large Tactile Album Cover (scales 0.78 paused -> 1.0 playing) -->
			<div class="flex-1 min-h-0 flex items-center justify-center py-2">
				<button
					type="button"
					on:click={() => (page = "lyrics")}
					aria-label="点击进入歌词"
					class="ml-am-cover w-full max-w-[min(82vw,340px)] aspect-square rounded-[14px] overflow-hidden cursor-pointer block"
					class:is-playing={isPlaying}
				>
					{#if currentTrack?.pic}
						{#key currentTrack.pic}
							<img
								src={currentTrack.pic}
								alt={currentTrack.name}
								class="ml-am-cover-img w-full h-full object-cover"
							/>
						{/key}
					{:else}
						<div class="w-full h-full flex items-center justify-center bg-white/10 text-white/35">
							<svg class="w-16 h-16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
						</div>
					{/if}
				</button>
			</div>

			<!-- Exact MeiloX Title.kt Row: Title/Artist left + Heart(34dp) & More(34dp) right -->
			<div class="flex items-center justify-between gap-3 mb-4 shrink-0">
				<div class="min-w-0 flex-1">
					<h1 class="ml-am-title text-[1.25rem] font-bold text-white leading-tight truncate">
						{currentTrack?.name || "未在播放"}
					</h1>
					<p class="ml-am-subtitle text-[0.95rem] text-white/48 truncate mt-0.5">
						{currentTrack?.artist || "选择曲目开始聆听"}
					</p>
				</div>

				<div class="flex items-center gap-2.5 shrink-0">
					<button
						type="button"
						on:click={() => (liked = !liked)}
						aria-label={liked ? "取消喜欢" : "喜欢"}
						class="w-[34px] h-[34px] rounded-full bg-white/14 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
					>
						<svg
							class="w-[18px] h-[18px]"
							viewBox="0 0 24 24"
							fill={liked ? "#ff375f" : "none"}
							stroke={liked ? "#ff375f" : "#ffffff"}
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
						</svg>
					</button>

					<button
						type="button"
						on:click={() => (page = "queue")}
						aria-label="歌单队列"
						class="w-[34px] h-[34px] rounded-full bg-white/14 flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer"
					>
						<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
							<circle cx="5" cy="12" r="2" />
							<circle cx="12" cy="12" r="2" />
							<circle cx="19" cy="12" r="2" />
						</svg>
					</button>
				</div>
			</div>

			<!-- MeiloX Progress + Transport + Volume -->
			<div class="shrink-0">
				<MeiloXControls
					{isPlaying}
					currentTime={preciseTime}
					{duration}
					{progress}
					{volume}
					{isMuted}
					{playMode}
					badgeText={qualityBadge}
					compact={true}
					showVolume={true}
					onTogglePlay={onTogglePlay}
					onPrev={onPrev}
					onNext={onNext}
					onCycleMode={onCycleMode}
					onSeekPercent={onSeekPercent}
					onVolumeChange={onVolumeChange}
					onToggleMute={onToggleMute}
				/>
			</div>
		</div>

	{:else if page === "lyrics"}
		<!-- LYRICS PAGE: Top 56px Mini Header + Full AMLL Spring Lyrics + Compact Controls -->
		<div class="flex-1 min-h-0 flex flex-col overflow-hidden">
			<!-- MeiloX Header (headerInset 24px, headerSize 56px, headerCorner 10px) -->
			<div class="px-6 pt-1 pb-2.5 flex items-center gap-3 shrink-0">
				<button
					type="button"
					on:click={() => (page = "artwork")}
					aria-label="返回封面"
					class="w-14 h-14 rounded-[10px] overflow-hidden bg-white/10 shadow-lg shrink-0 active:scale-95 transition-transform cursor-pointer"
				>
					{#if currentTrack?.pic}
						<img src={currentTrack.pic} alt={currentTrack.name} class="w-full h-full object-cover" />
					{/if}
				</button>

				<button
					type="button"
					on:click={() => (page = "artwork")}
					class="flex-1 min-w-0 text-left cursor-pointer"
				>
					<div class="text-[1rem] font-bold text-white truncate leading-snug">
						{currentTrack?.name || "歌词"}
					</div>
					<div class="text-[0.82rem] text-white/52 truncate mt-0.5">
						{currentTrack?.artist || ""}
					</div>
				</button>

				<div class="flex items-center gap-1.5 shrink-0">
					{#if hasAnyTranslation}
						<button
							type="button"
							on:click={() => (showTranslation = !showTranslation)}
							class="w-8 h-8 rounded-full text-xs font-bold transition-colors cursor-pointer {showTranslation ? 'bg-white text-[#0b0c12]' : 'bg-white/14 text-white/70'}"
							aria-label="切换翻译"
						>
							译
						</button>
					{/if}
					{#if hasAnyRoman}
						<button
							type="button"
							on:click={() => (showRoman = !showRoman)}
							class="w-8 h-8 rounded-full text-xs font-bold transition-colors cursor-pointer {showRoman ? 'bg-white text-[#0b0c12]' : 'bg-white/14 text-white/70'}"
							aria-label="切换音译"
						>
							音
						</button>
					{/if}
				</div>
			</div>

			<!-- Locked Viewport-Height Lyrics Canvas (zero body scroll overflow!) -->
			<div class="flex-1 min-h-0 overflow-hidden px-2">
				<MeiloXLyricsView
					{useTtml}
					{ttmlLoading}
					{ttmlLines}
					{lrcGroups}
					{activeLineIndex}
					{preciseTime}
					{showTranslation}
					{showRoman}
					variant="meilox"
					compact={true}
					onSeekTime={onSeekTime}
				/>
			</div>

			<!-- Compact Controls above Action Toolbar -->
			<div class="px-[26px] pt-1 shrink-0">
				<MeiloXControls
					{isPlaying}
					currentTime={preciseTime}
					{duration}
					{progress}
					{volume}
					{isMuted}
					{playMode}
					badgeText={qualityBadge}
					compact={true}
					showVolume={false}
					onTogglePlay={onTogglePlay}
					onPrev={onPrev}
					onNext={onNext}
					onCycleMode={onCycleMode}
					onSeekPercent={onSeekPercent}
					onVolumeChange={onVolumeChange}
					onToggleMute={onToggleMute}
				/>
			</div>
		</div>

	{:else}
		<!-- QUEUE PAGE: Top 56px Mini Header + Search + Scrollable Preset Playlist -->
		<div class="flex-1 min-h-0 flex flex-col overflow-hidden">
			<div class="px-6 pt-1 pb-2.5 flex items-center gap-3 shrink-0">
				<button
					type="button"
					on:click={() => (page = "artwork")}
					aria-label="返回封面"
					class="w-14 h-14 rounded-[10px] overflow-hidden bg-white/10 shadow-lg shrink-0 active:scale-95 transition-transform cursor-pointer"
				>
					{#if currentTrack?.pic}
						<img src={currentTrack.pic} alt={currentTrack.name} class="w-full h-full object-cover" />
					{/if}
				</button>

				<div class="flex-1 min-w-0">
					<div class="text-[1rem] font-bold text-white truncate leading-snug">
						{currentTrack?.name || "预设歌单"}
					</div>
					<div class="text-[0.82rem] text-white/52 truncate mt-0.5">
						{currentTrack?.artist || ""} · {currentIndex + 1}/{playlist.length}
					</div>
				</div>

				<button
					type="button"
					on:click={onTogglePlay}
					aria-label={isPlaying ? "暂停" : "播放"}
					class="w-10 h-10 rounded-full bg-white/16 text-white flex items-center justify-center active:scale-90 transition-transform cursor-pointer shrink-0"
				>
					{#if isPlaying}
						<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1.4"/><rect x="14" y="4" width="4" height="16" rx="1.4"/></svg>
					{:else}
						<svg class="w-4.5 h-4.5 translate-x-0.5" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5a1.5 1.5 0 0 1 2.25-1.3l11 6.5a1.5 1.5 0 0 1 0 2.6l-11 6.5A1.5 1.5 0 0 1 7 17.5v-13z"/></svg>
					{/if}
				</button>
			</div>

			<div class="px-6 pb-2.5 shrink-0">
				<div class="relative">
					<input
						type="search"
						bind:value={searchQuery}
						placeholder="搜索预设歌单…"
						class="w-full h-9 pl-9 pr-3 rounded-xl bg-white/12 border border-white/14 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-white/35"
					/>
					<svg class="w-4 h-4 text-white/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
				</div>
			</div>

			<div class="flex-1 min-h-0 overflow-y-auto px-4 divide-y divide-white/8">
				{#each filteredPlaylist as { track, idx } (idx)}
					<button
						type="button"
						on:click={() => onSelectTrack(idx)}
						class="w-full px-2.5 py-2.5 flex items-center gap-3 text-left rounded-xl transition-colors cursor-pointer hover:bg-white/10 {idx === currentIndex ? 'bg-white/14' : ''}"
					>
						<div class="w-6 text-center shrink-0">
							{#if idx === currentIndex && isPlaying}
								<EqualizerBars paused={false} containerClass="h-3 w-3.5 gap-[2px] mx-auto" />
							{:else}
								<span class="font-mono text-xs {idx === currentIndex ? 'text-white font-bold' : 'text-white/40'}">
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
							<div class="text-sm font-semibold truncate text-white">{track.name}</div>
							<div class="text-xs text-white/52 truncate mt-0.5">{track.artist}</div>
						</div>
					</button>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Exact MeiloX PlayerActionToolbar (SpaceEvenly translucent white icons with squircle active pill) -->
	<div class="px-8 pt-2 flex items-center justify-evenly shrink-0">
		<!-- Lyrics Quote Bubble Icon -->
		<button
			type="button"
			on:click={() => togglePage("lyrics")}
			aria-label="歌词"
			aria-pressed={page === "lyrics"}
			class="ml-action-icon w-11 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-all"
			class:is-selected={page === "lyrics"}
		>
			<svg class="w-5 h-5" viewBox="0 0 24 24" fill={page === "lyrics" ? "currentColor" : "none"} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
				<path d="M8 9h8M8 13h5" stroke={page === "lyrics" ? "#0b0c12" : "currentColor"} />
			</svg>
		</button>

		<!-- Play Mode Icon -->
		<button
			type="button"
			on:click={onCycleMode}
			aria-label={`播放模式：${playModeLabel}`}
			class="ml-action-icon w-11 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-all"
			class:is-selected={playMode !== 0}
		>
			{#if playMode === 1}
				<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/></svg>
			{:else if playMode === 2}
				<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>
			{:else}
				<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
			{/if}
		</button>

		<!-- Queue List Icon -->
		<button
			type="button"
			on:click={() => togglePage("queue")}
			aria-label="歌单"
			aria-pressed={page === "queue"}
			class="ml-action-icon w-11 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-all"
			class:is-selected={page === "queue"}
		>
			<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
				<line x1="8" y1="6" x2="21" y2="6" />
				<line x1="8" y1="12" x2="21" y2="12" />
				<line x1="8" y1="18" x2="21" y2="18" />
				<line x1="3" y1="6" x2="3.01" y2="6" />
				<line x1="3" y1="12" x2="3.01" y2="12" />
				<line x1="3" y1="18" x2="3.01" y2="18" />
			</svg>
		</button>
	</div>
</div>

<style>
	.ml-am-cover {
		box-shadow: 0 22px 54px -16px rgba(0, 0, 0, 0.7);
		transform: scale(0.78);
		transition:
			transform 0.48s cubic-bezier(0.25, 1, 0.5, 1),
			box-shadow 0.48s ease;
		will-change: transform;
	}

	.ml-am-cover.is-playing {
		transform: scale(1);
		transition:
			transform 0.64s cubic-bezier(0.34, 1.38, 0.64, 1),
			box-shadow 0.55s ease;
		box-shadow:
			0 28px 66px -14px rgba(0, 0, 0, 0.72),
			0 18px 56px -16px rgba(var(--ml-glow-rgb, 198, 96, 52), 0.55);
	}

	.ml-am-cover-img {
		animation: mlAmArtIn 400ms cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	@keyframes mlAmArtIn {
		from {
			opacity: 0;
			transform: scale(0.92);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	.ml-am-title,
	.ml-am-subtitle {
		text-shadow: 0 2px 12px rgba(0, 0, 0, 0.3);
	}

	.ml-action-icon {
		color: rgba(255, 255, 255, 0.56);
	}

	.ml-action-icon:active {
		transform: scale(0.88);
	}

	.ml-action-icon.is-selected {
		color: #ffffff;
		background: rgba(255, 255, 255, 0.22);
		box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
	}
</style>
