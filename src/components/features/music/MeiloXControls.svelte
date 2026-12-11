<script lang="ts">
	import {
		formatElapsedTime,
		formatRemainingTime,
	} from "./meilox-motion";

	export let isPlaying = false;
	export let currentTime = 0;
	export let duration = 0;
	export let progress = 0;
	export let volume = 0.7;
	export let isMuted = false;
	export let playMode = 0; // 0: list, 1: one, 2: random
	export let badgeText = "";
	export let compact = false;
	export let showVolume = true;
	export let showPlaylistButton = false;
	export let playlistActive = false;

	export let onTogglePlay: () => void;
	export let onPrev: () => void;
	export let onNext: () => void;
	export let onCycleMode: () => void;
	export let onSeekPercent: (pct: number) => void;
	export let onVolumeChange: (val: number) => void;
	export let onToggleMute: () => void;
	export let onTogglePlaylist: (() => void) | undefined = undefined;

	// Apple Music / MeiloX Scrubber Drag State (7px -> 12px spring morph)
	let scrubbing = false;
	let scrubFraction: number | null = null;
	let scrubEl: HTMLDivElement | undefined;

	// Volume Drag State
	let volDragging = false;
	let volEl: HTMLDivElement | undefined;

	// MeiloX 3-Triangle Skip Cascade trigger counters
	let prevKick = 0;
	let nextKick = 0;
	let playBounce = false;
	let playBounceTimer: number | null = null;

	function triggerPlayMorph() {
		playBounce = false;
		requestAnimationFrame(() => {
			playBounce = true;
			if (playBounceTimer !== null) window.clearTimeout(playBounceTimer);
			playBounceTimer = window.setTimeout(() => {
				playBounce = false;
			}, 300);
		});
		onTogglePlay();
	}

	function triggerPrev() {
		prevKick += 1;
		onPrev();
	}

	function triggerNext() {
		nextKick += 1;
		onNext();
	}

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
		const finalPct = computeFraction(scrubEl, e.clientX);
		scrubbing = false;
		scrubFraction = null;
		try {
			scrubEl.releasePointerCapture(e.pointerId);
		} catch {
			// ignore
		}
		onSeekPercent(finalPct);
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

	$: displayFraction =
		scrubFraction !== null
			? scrubFraction
			: Math.max(0, Math.min(1, progress / 100));
	$: displayTime =
		scrubFraction !== null && duration > 0
			? scrubFraction * duration
			: currentTime;
	$: elapsedLabel = formatElapsedTime(displayTime);
	$: remainingLabel = formatRemainingTime(displayTime, duration);
	$: effectiveVol = isMuted ? 0 : volume;
	$: playModeLabel =
		playMode === 1 ? "单曲循环" : playMode === 2 ? "随机播放" : "列表循环";
</script>

<div class="w-full space-y-3.5">
	<!-- Apple Music / MeiloX Morphing Progress Slider -->
	<div class="space-y-1.5">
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
			class="ml-slider-hit w-full h-6 flex items-center cursor-pointer touch-none select-none"
			class:is-pressed={scrubbing}
		>
			<div class="ml-slider-rail w-full">
				<div
					class="ml-slider-fill"
					style="width: {(displayFraction * 100).toFixed(2)}%;"
				></div>
			</div>
		</div>

		<div class="flex items-center justify-between gap-2 text-[0.7rem] font-mono tracking-tight">
			<span
				class="transition-colors duration-200"
				class:text-white={scrubbing}
				class:text-white-55={!scrubbing}
			>
				{elapsedLabel}
			</span>

			{#if badgeText}
				<span class="ml-quality-badge px-2 py-0.5 rounded-md text-[0.62rem] font-sans font-semibold tracking-wide">
					{badgeText}
				</span>
			{/if}

			<span
				class="transition-colors duration-200"
				class:text-white={scrubbing}
				class:text-white-55={!scrubbing}
			>
				{remainingLabel}
			</span>
		</div>
	</div>

	<!-- Transport Row: Mode · Skip Prev · Play/Pause Morph · Skip Next · Playlist -->
	<div class="flex items-center justify-between" class:justify-center={compact} class:gap-8={compact}>
		{#if !compact}
			<button
				type="button"
				on:click={onCycleMode}
				aria-label={`播放模式：${playModeLabel}`}
				title={playModeLabel}
				class="ml-icon-btn w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
				class:is-lit={playMode !== 0}
			>
				{#if playMode === 1}
					<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"></path><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><path d="M7 22l-4-4 4-4"></path><path d="M21 13v2a4 4 0 0 1-4 4H3"></path><path d="M11 10h1v4"></path></svg>
				{:else if playMode === 2}
					<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"></path><path d="M4 20L21 3"></path><path d="M21 16v5h-5"></path><path d="M15 15l6 6"></path><path d="M4 4l5 5"></path></svg>
				{:else}
					<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"></path><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><path d="M7 22l-4-4 4-4"></path><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
				{/if}
			</button>
		{/if}

		<!-- Apple Music 3-Triangle Skip Previous -->
		<button
			type="button"
			on:click={triggerPrev}
			aria-label="上一曲"
			class="ml-transport-btn w-12 h-12 rounded-full flex items-center justify-center cursor-pointer"
		>
			{#key prevKick}
				<span class="ml-skip-glyph is-prev" class:is-animating={prevKick > 0}>
					<svg class="ml-tri ml-tri-enter" viewBox="0 0 14 16" fill="currentColor"><path d="M12.5 2.1a1.2 1.2 0 0 0-1.8-1L1.6 6.9a1.3 1.3 0 0 0 0 2.2l9.1 5.8a1.2 1.2 0 0 0 1.8-1V2.1z"/></svg>
					<svg class="ml-tri ml-tri-mid" viewBox="0 0 14 16" fill="currentColor"><path d="M12.5 2.1a1.2 1.2 0 0 0-1.8-1L1.6 6.9a1.3 1.3 0 0 0 0 2.2l9.1 5.8a1.2 1.2 0 0 0 1.8-1V2.1z"/></svg>
					<svg class="ml-tri ml-tri-exit" viewBox="0 0 14 16" fill="currentColor"><path d="M12.5 2.1a1.2 1.2 0 0 0-1.8-1L1.6 6.9a1.3 1.3 0 0 0 0 2.2l9.1 5.8a1.2 1.2 0 0 0 1.8-1V2.1z"/></svg>
				</span>
			{/key}
		</button>

		<!-- MeiloX Play/Pause Contraction Morph Button -->
		<button
			type="button"
			on:click={triggerPlayMorph}
			aria-label={isPlaying ? "暂停" : "播放"}
			class="ml-play-core w-16 h-16 rounded-full flex items-center justify-center cursor-pointer"
		>
			<span class="ml-play-morph relative w-9 h-9 flex items-center justify-center" class:is-bouncing={playBounce}>
				<svg
					class="ml-glyph-layer w-8 h-8"
					class:is-shown={isPlaying}
					viewBox="0 0 24 24"
					fill="currentColor"
				>
					<rect x="5.5" y="4" width="4.4" height="16" rx="1.6" />
					<rect x="14.1" y="4" width="4.4" height="16" rx="1.6" />
				</svg>
				<svg
					class="ml-glyph-layer w-8 h-8 translate-x-[1.5px]"
					class:is-shown={!isPlaying}
					viewBox="0 0 24 24"
					fill="currentColor"
				>
					<path d="M6.8 4.4a1.6 1.6 0 0 1 2.4-1.38l11.2 6.6a1.6 1.6 0 0 1 0 2.76l-11.2 6.6A1.6 1.6 0 0 1 6.8 17.6V4.4z" />
				</svg>
			</span>
		</button>

		<!-- Apple Music 3-Triangle Skip Next -->
		<button
			type="button"
			on:click={triggerNext}
			aria-label="下一曲"
			class="ml-transport-btn w-12 h-12 rounded-full flex items-center justify-center cursor-pointer"
		>
			{#key nextKick}
				<span class="ml-skip-glyph is-next" class:is-animating={nextKick > 0}>
					<svg class="ml-tri ml-tri-enter" viewBox="0 0 14 16" fill="currentColor"><path d="M1.5 2.1a1.2 1.2 0 0 1 1.8-1l9.1 5.8a1.3 1.3 0 0 1 0 2.2l-9.1 5.8a1.2 1.2 0 0 1-1.8-1V2.1z"/></svg>
					<svg class="ml-tri ml-tri-mid" viewBox="0 0 14 16" fill="currentColor"><path d="M1.5 2.1a1.2 1.2 0 0 1 1.8-1l9.1 5.8a1.3 1.3 0 0 1 0 2.2l-9.1 5.8a1.2 1.2 0 0 1-1.8-1V2.1z"/></svg>
					<svg class="ml-tri ml-tri-exit" viewBox="0 0 14 16" fill="currentColor"><path d="M1.5 2.1a1.2 1.2 0 0 1 1.8-1l9.1 5.8a1.3 1.3 0 0 1 0 2.2l-9.1 5.8a1.2 1.2 0 0 1-1.8-1V2.1z"/></svg>
				</span>
			{/key}
		</button>

		{#if !compact && showPlaylistButton && onTogglePlaylist}
			<button
				type="button"
				on:click={onTogglePlaylist}
				aria-label="切换歌单"
				title="预设歌单"
				class="ml-icon-btn w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
				class:is-lit={playlistActive}
			>
				<svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
			</button>
		{/if}
	</div>

	<!-- Apple Music Morphing Volume Rail -->
	{#if showVolume}
		<div class="flex items-center gap-3 pt-1">
			<button
				type="button"
				on:click={onToggleMute}
				aria-label={isMuted ? "取消静音" : "静音"}
				class="text-white/55 hover:text-white transition-colors cursor-pointer shrink-0"
			>
				{#if effectiveVol === 0}
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
				{:else}
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M11 5L6 9H2v6h4l5 4V5z"/></svg>
				{/if}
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
				class="ml-slider-hit ml-vol-hit flex-1 h-5 flex items-center cursor-pointer touch-none select-none"
				class:is-pressed={volDragging}
			>
				<div class="ml-slider-rail w-full">
					<div
						class="ml-slider-fill"
						style="width: {(effectiveVol * 100).toFixed(1)}%;"
					></div>
				</div>
			</div>

			<svg class="w-4 h-4 text-white/55 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" stroke="none"></path>
				<path d="M15.5 8.5a5 5 0 0 1 0 7"></path>
				<path d="M18.8 5.5a9.5 9.5 0 0 1 0 13"></path>
			</svg>
		</div>
	{/if}
</div>

<style>
	.text-white-55 {
		color: rgba(255, 255, 255, 0.52);
	}

	.ml-quality-badge {
		background: rgba(255, 255, 255, 0.12);
		color: rgba(255, 255, 255, 0.82);
		border: 1px solid rgba(255, 255, 255, 0.14);
		backdrop-filter: blur(12px);
	}

	/* Exact MeiloX AppleMusicProgressSlider: 7px -> 12px + scale(1.035) + opacity 0.6 -> 0.88 */
	.ml-slider-rail {
		position: relative;
		height: 7px;
		border-radius: 9999px;
		background: rgba(255, 255, 255, 0.22);
		overflow: hidden;
		opacity: 0.72;
		transform: scale(1);
		transition:
			height 0.32s cubic-bezier(0.34, 1.45, 0.64, 1),
			transform 0.32s cubic-bezier(0.34, 1.45, 0.64, 1),
			opacity 0.22s ease,
			box-shadow 0.25s ease;
	}

	.ml-vol-hit .ml-slider-rail {
		height: 5.5px;
	}

	.ml-slider-hit:hover .ml-slider-rail {
		opacity: 0.86;
	}

	.ml-slider-hit.is-pressed .ml-slider-rail {
		height: 12px;
		opacity: 0.96;
		transform: scale(1.03);
		box-shadow: 0 0 16px rgba(255, 255, 255, 0.22);
	}

	.ml-vol-hit.is-pressed .ml-slider-rail {
		height: 10px;
	}

	.ml-slider-fill {
		height: 100%;
		border-radius: 9999px;
		background: rgba(255, 255, 255, 0.94);
	}

	/* Transport & Play Morph */
	.ml-play-core {
		color: #ffffff;
		background: rgba(255, 255, 255, 0.11);
		border: 1px solid rgba(255, 255, 255, 0.18);
		backdrop-filter: blur(22px) saturate(1.6);
		-webkit-backdrop-filter: blur(22px) saturate(1.6);
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.28),
			0 12px 28px -10px rgba(0, 0, 0, 0.55);
		transition:
			transform 0.22s cubic-bezier(0.34, 1.5, 0.64, 1),
			background-color 0.2s ease;
	}

	.ml-play-core:hover {
		background: rgba(255, 255, 255, 0.18);
	}

	.ml-play-core:active {
		transform: scale(0.88);
	}

	.ml-play-morph.is-bouncing {
		animation: mlPlayContract 280ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	@keyframes mlPlayContract {
		0% {
			transform: scale(1);
		}
		22% {
			transform: scale(0.34);
		}
		100% {
			transform: scale(1);
		}
	}

	.ml-glyph-layer {
		position: absolute;
		opacity: 0;
		transition: opacity 110ms linear;
	}

	.ml-glyph-layer.is-shown {
		opacity: 1;
	}

	.ml-transport-btn {
		color: rgba(255, 255, 255, 0.92);
		transition:
			transform 0.2s cubic-bezier(0.34, 1.4, 0.64, 1),
			background-color 0.18s ease;
	}

	.ml-transport-btn:hover {
		background: rgba(255, 255, 255, 0.1);
	}

	.ml-transport-btn:active {
		transform: scale(0.86);
	}

	.ml-icon-btn {
		color: rgba(255, 255, 255, 0.64);
		transition:
			color 0.18s ease,
			background-color 0.18s ease,
			transform 0.18s ease;
	}

	.ml-icon-btn:hover {
		color: #ffffff;
		background: rgba(255, 255, 255, 0.1);
	}

	.ml-icon-btn.is-lit {
		color: #ffffff;
		background: rgba(255, 255, 255, 0.18);
		box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
	}

	/* Exact MeiloX 3-Triangle Apple Music Skip Cascade (520ms) */
	.ml-skip-glyph {
		position: relative;
		width: 26px;
		height: 16px;
		display: inline-block;
	}

	.ml-tri {
		position: absolute;
		top: 0;
		width: 13px;
		height: 16px;
	}

	/* Resting: mid at 0, exit at 12px, enter hidden */
	.ml-skip-glyph.is-next .ml-tri-enter {
		left: 0;
		opacity: 0;
		transform: translateX(-6px) scale(0);
	}
	.ml-skip-glyph.is-next .ml-tri-mid {
		left: 0;
	}
	.ml-skip-glyph.is-next .ml-tri-exit {
		left: 12px;
	}

	.ml-skip-glyph.is-prev .ml-tri-enter {
		right: 0;
		opacity: 0;
		transform: translateX(6px) scale(0);
	}
	.ml-skip-glyph.is-prev .ml-tri-mid {
		right: 0;
	}
	.ml-skip-glyph.is-prev .ml-tri-exit {
		right: 12px;
	}

	.ml-skip-glyph.is-next.is-animating .ml-tri-enter {
		animation: mlNextEnter 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
	}
	.ml-skip-glyph.is-next.is-animating .ml-tri-mid {
		animation: mlNextMid 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
	}
	.ml-skip-glyph.is-next.is-animating .ml-tri-exit {
		animation: mlNextExit 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
	}

	.ml-skip-glyph.is-prev.is-animating .ml-tri-enter {
		animation: mlPrevEnter 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
	}
	.ml-skip-glyph.is-prev.is-animating .ml-tri-mid {
		animation: mlPrevMid 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
	}
	.ml-skip-glyph.is-prev.is-animating .ml-tri-exit {
		animation: mlPrevExit 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
	}

	@keyframes mlNextEnter {
		0% { opacity: 0; transform: translateX(-6px) scale(0); }
		28% { opacity: 0.92; transform: translateX(-1px) scale(0.75); }
		68% { opacity: 1; transform: translateX(1.5px) scale(1.04); }
		100% { opacity: 1; transform: translateX(0) scale(1); }
	}
	@keyframes mlNextMid {
		0% { transform: translateX(0) scale(1); }
		38% { transform: translateX(11px) scale(0.9); }
		72% { transform: translateX(13.5px) scale(1.03); }
		100% { transform: translateX(12px) scale(1); }
	}
	@keyframes mlNextExit {
		0% { opacity: 1; transform: translateX(0) scale(1); }
		22% { opacity: 0; transform: translateX(5px) scale(0); }
		100% { opacity: 0; transform: translateX(5px) scale(0); }
	}

	@keyframes mlPrevEnter {
		0% { opacity: 0; transform: translateX(6px) scale(0); }
		28% { opacity: 0.92; transform: translateX(1px) scale(0.75); }
		68% { opacity: 1; transform: translateX(-1.5px) scale(1.04); }
		100% { opacity: 1; transform: translateX(0) scale(1); }
	}
	@keyframes mlPrevMid {
		0% { transform: translateX(0) scale(1); }
		38% { transform: translateX(-11px) scale(0.9); }
		72% { transform: translateX(-13.5px) scale(1.03); }
		100% { transform: translateX(-12px) scale(1); }
	}
	@keyframes mlPrevExit {
		0% { opacity: 1; transform: translateX(0) scale(1); }
		22% { opacity: 0; transform: translateX(-5px) scale(0); }
		100% { opacity: 0; transform: translateX(-5px) scale(0); }
	}
</style>
