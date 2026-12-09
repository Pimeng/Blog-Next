<script lang="ts">
	import type { Track } from "./music-types";

	export let currentTrack: Track | null = null;
	export let isPlaying = false;
	export let activeLyric = "";
	export let progress = 0;
	export let currentTimeStr = "0:00";
	export let durationStr = "0:00";
	export let volume = 0.7;
	export let isMuted = false;
	export let open = false;
	export let onPrev: () => void;
	export let onTogglePlay: () => void;
	export let onNext: () => void;
	export let onSeek: (e: MouseEvent) => void;
	export let onVolumeChange: (e: Event) => void;
</script>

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
			on:click={onSeek}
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
				on:click={onPrev}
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
				on:click={onTogglePlay}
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
				on:click={onNext}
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
				on:input={onVolumeChange}
				tabindex={open ? 0 : -1}
				aria-label="音量"
				class="w-16 accent-[var(--accent)] cursor-pointer"
			/>
		</div>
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
		.tea-view-enter,
		.tea-cover-img,
		.tea-track-meta,
		.tea-lyric-line {
			animation: none !important;
		}

		.tea-icon-layer,
		.tea-cover-box {
			transition: none !important;
		}
	}
</style>
