<script lang="ts">
	import { onDestroy, tick } from "svelte";
	import {
		karaokeGlowIntensity,
		karaokeLiftOffset,
		sampleWaitingDots,
		SpringScroller,
	} from "./meilox-motion";
	import type { TtmlLine, TtmlWord } from "./ttml-parser";

	export interface LrcDisplayGroup {
		id: string;
		time: number;
		original: string;
		translation: string;
		startIndex: number;
		endIndex: number;
	}

	export let useTtml = false;
	export let ttmlLoading = false;
	export let ttmlLines: TtmlLine[] = [];
	export let lrcGroups: LrcDisplayGroup[] = [];
	export let activeLineIndex = -1;
	export let preciseTime = 0;
	export let showTranslation = true;
	export let showRoman = false;
	export let enableBlur = true;
	export let compact = false;
	export let variant: "rnp" | "meilox" = "meilox";
	export let onSeekTime: (time: number) => void;

	let containerEl: HTMLDivElement | undefined;
	let userScrolling = false;
	let resumeTimer: number | null = null;
	let lastScrolledIdx = -99;
	const scroller = new SpringScroller();

	function wordProgress(word: TtmlWord, now: number): number {
		if (now <= word.startTime) return 0;
		if (now >= word.endTime) return 1;
		return (now - word.startTime) / Math.max(0.04, word.endTime - word.startTime);
	}

	function handleUserScroll() {
		userScrolling = true;
		scroller.stop();
		if (resumeTimer !== null) window.clearTimeout(resumeTimer);
		resumeTimer = window.setTimeout(() => {
			userScrolling = false;
			resumeTimer = null;
		}, 3800);
	}

	function scrollToIndex(idx: number, mode: "follow" | "select" = "follow") {
		if (!containerEl || containerEl.offsetParent === null) return;
		const selector =
			idx >= 0 ? `[data-lyric-idx="${idx}"]` : "[data-waiting-intro='1']";
		const targetEl = containerEl.querySelector<HTMLElement>(selector);
		if (!targetEl) return;
		const anchorRatio = compact ? 0.34 : 0.36;
		const targetTop =
			targetEl.offsetTop -
			containerEl.clientHeight * anchorRatio +
			targetEl.clientHeight / 2;
		scroller.animateTo(containerEl, Math.max(0, targetTop), mode);
	}

	function handleLineClick(time: number, idx: number) {
		userScrolling = false;
		if (resumeTimer !== null) {
			window.clearTimeout(resumeTimer);
			resumeTimer = null;
		}
		onSeekTime(time);
		lastScrolledIdx = idx;
		void tick().then(() => scrollToIndex(idx, "select"));
	}

	$: if (activeLineIndex !== lastScrolledIdx) {
		lastScrolledIdx = activeLineIndex;
		if (!userScrolling && activeLineIndex >= 0) {
			void tick().then(() => scrollToIndex(activeLineIndex, "follow"));
		}
	}

	// Intro waiting dots (when first vocal starts >= 3.6s)
	$: firstStart = useTtml
		? (ttmlLines[0]?.startTime ?? 0)
		: (lrcGroups[0]?.time ?? 0);
	$: introDots =
		firstStart >= 3.6
			? sampleWaitingDots(0, firstStart, preciseTime)
			: { visible: false, slotProgress: 0, scale: 1, opacities: [0, 0, 0] as [number, number, number] };

	// Precompute interlude gaps (>= 4.0s between consecutive TTML lines)
	$: interludeAfter = useTtml
		? ttmlLines.map((line, i) => {
				const next = ttmlLines[i + 1];
				if (!next) return null;
				const gap = next.startTime - line.endTime;
				return gap >= 4.0 ? { start: line.endTime, end: next.startTime } : null;
			})
		: [];

	onDestroy(() => {
		scroller.stop();
		if (resumeTimer !== null) window.clearTimeout(resumeTimer);
	});
</script>

{#if ttmlLoading && ttmlLines.length === 0 && lrcGroups.length === 0}
	<div class="h-full flex items-center justify-center gap-2.5 text-sm text-white/65">
		<span class="w-5 h-5 rounded-full border-2 border-white/75 border-t-transparent animate-spin"></span>
		<span>正在加载 AMLL 高质逐字歌词…</span>
	</div>
{:else if useTtml || lrcGroups.length > 0}
	<div
		bind:this={containerEl}
		on:wheel={handleUserScroll}
		on:touchmove={handleUserScroll}
		class="ml-lyrics-scroll h-full overflow-y-auto tea-no-scrollbar {variant === 'rnp' ? 'is-rnp pr-8 pl-2 py-[34vh] space-y-7' : compact ? 'px-4 py-28 space-y-5' : 'pr-5 pl-1 py-40 space-y-6'}"
		class:is-scrolling={userScrolling}
		class:no-blur={!enableBlur}
	>
		<!-- Intro Waiting Dots (MeiloX LyricWaitingDots) -->
		{#if introDots.visible}
			<div
				data-waiting-intro="1"
				class="ml-waiting-slot flex items-center pl-3 overflow-hidden"
				style="height: {(44 * introDots.slotProgress).toFixed(1)}px;"
			>
				<div class="flex items-center gap-2.5">
					{#each introDots.opacities as alpha}
						<span
							class="ml-wait-dot"
							style="opacity: {alpha.toFixed(3)}; transform: scale({introDots.scale.toFixed(3)});"
						></span>
					{/each}
				</div>
			</div>
		{/if}

		{#if useTtml}
			{#each ttmlLines as line, idx (line.id)}
				{@const isActive = idx === activeLineIndex}
				{@const dist = activeLineIndex < 0 ? 0 : Math.abs(idx - activeLineIndex)}
				{@const rowDelay = Math.min(dist * 42, 190)}
				{@const gap = interludeAfter[idx]}
				<button
					type="button"
					data-lyric-idx={idx}
					on:click={() => handleLineClick(line.startTime, idx)}
					style="--row-delay: {rowDelay}ms;"
					class="ml-lyric-row w-full block cursor-pointer rounded-2xl px-3 py-1.5 hover:bg-white/6 {line.isDuet ? 'text-right origin-right' : 'text-left origin-left'}"
					class:is-active={isActive}
					class:is-d1={dist === 1}
					class:is-d2={dist === 2}
					class:is-d3={dist >= 3}
				>
					<p class="ml-lyric-main {compact ? 'text-[1.42rem] leading-[1.34]' : 'text-[clamp(1.55rem,2.35vw,2.25rem)] leading-[1.3]'} font-bold tracking-tight">
						{#if line.words.length > 0}
							{#each line.words as w}
								{@const p = isActive
									? wordProgress(w, preciseTime)
									: idx < activeLineIndex
										? 1
										: 0}
								{@const liftPx = isActive ? karaokeLiftOffset(p) : 0}
								{@const glow = isActive
									? karaokeGlowIntensity(p, w.endTime - w.startTime)
									: 0}
								<span
									class="ml-word"
									style="--fill: {(p * 100).toFixed(1)}%; --lift: {liftPx.toFixed(2)}px; --glow: {(glow * 10).toFixed(1)}px; --glow-a: {(glow * 0.48).toFixed(3)};"
								>{w.text}{w.trailingSpace ? " " : ""}</span>
							{/each}
						{:else}
							<span class="ml-plain">{line.text}</span>
						{/if}
					</p>

					{#if showRoman && line.roman}
						<p class="ml-lyric-roman {compact ? 'text-xs' : 'text-[0.95rem]'} mt-1.5 font-normal tracking-wide">
							{line.roman}
						</p>
					{/if}

					{#if showTranslation && line.translation}
						<p class="ml-lyric-trans {compact ? 'text-[0.92rem]' : variant === 'rnp' ? 'text-[clamp(1.25rem,1.85vw,1.75rem)]' : 'text-[1.02rem]'} mt-1.5 font-normal leading-snug">
							{line.translation}
						</p>
					{/if}

					{#if line.bg}
						<p class="{compact ? 'text-[0.94rem]' : 'text-[1.06rem]'} text-white/55 mt-1.5 font-semibold leading-snug">
							({#if line.bg.words.length > 0}{#each line.bg.words as bw}{@const bp = wordProgress(bw, preciseTime)}<span class="ml-word-inline" style="--fill: {(bp * 100).toFixed(1)}%;">{bw.text}{bw.trailingSpace ? " " : ""}</span>{/each}{:else}{line.bg.text}{/if})
						</p>
					{/if}
				</button>

				{#if gap}
					{@const dots = sampleWaitingDots(gap.start, gap.end, preciseTime)}
					{#if dots.visible}
						<div
							class="ml-waiting-slot flex items-center pl-3 overflow-hidden"
							style="height: {(44 * dots.slotProgress).toFixed(1)}px;"
						>
							<div class="flex items-center gap-2.5">
								{#each dots.opacities as alpha}
									<span
										class="ml-wait-dot"
										style="opacity: {alpha.toFixed(3)}; transform: scale({dots.scale.toFixed(3)});"
									></span>
								{/each}
							</div>
						</div>
					{/if}
				{/if}
			{/each}
		{:else}
			{#each lrcGroups as group, idx (group.id)}
				{@const isActive = idx === activeLineIndex}
				{@const dist = activeLineIndex < 0 ? 0 : Math.abs(idx - activeLineIndex)}
				{@const rowDelay = Math.min(dist * 42, 190)}
				<button
					type="button"
					data-lyric-idx={idx}
					on:click={() => handleLineClick(group.time, idx)}
					style="--row-delay: {rowDelay}ms;"
					class="ml-lyric-row w-full block text-left origin-left cursor-pointer rounded-2xl px-3 py-1.5 hover:bg-white/6"
					class:is-active={isActive}
					class:is-d1={dist === 1}
					class:is-d2={dist === 2}
					class:is-d3={dist >= 3}
				>
					<p class="ml-lyric-main ml-plain {compact ? 'text-[1.36rem] leading-[1.36]' : 'text-[clamp(1.48rem,2.25vw,2.15rem)] leading-[1.32]'} font-bold tracking-tight">
						{group.original}
					</p>
					{#if showTranslation && group.translation}
						<p class="ml-lyric-trans {compact ? 'text-[0.9rem]' : variant === 'rnp' ? 'text-[clamp(1.22rem,1.8vw,1.7rem)]' : 'text-[1rem]'} mt-1.5 font-normal leading-snug">
							{group.translation}
						</p>
					{/if}
				</button>
			{/each}
		{/if}
	</div>
{:else}
	<div class="h-full flex flex-col items-center justify-center gap-2 text-center px-6">
		<p class="text-base font-semibold text-white/80">暂无同步歌词</p>
		<p class="text-xs text-white/50">当前曲目可能是纯音乐或暂未收录歌词</p>
	</div>
{/if}

<style>
	.ml-lyrics-scroll {
		-webkit-mask-image: linear-gradient(
			to bottom,
			transparent 0%,
			#000 13%,
			#000 84%,
			transparent 100%
		);
		mask-image: linear-gradient(
			to bottom,
			transparent 0%,
			#000 13%,
			#000 84%,
			transparent 100%
		);
	}

	.ml-wait-dot {
		width: 11px;
		height: 11px;
		border-radius: 9999px;
		background: rgb(var(--lyric-ink-rgb, 255, 255, 255));
		box-shadow: 0 0 12px rgba(var(--lyric-ink-rgb, 255, 255, 255), 0.55);
		will-change: transform, opacity;
	}

	/* Staggered cascade transition matching MeiloX LyricRowMotion */
	.ml-lyric-row {
		opacity: 0.38;
		transform: scale(0.95);
		filter: blur(0px);
		transition:
			transform 0.52s cubic-bezier(0.22, 1, 0.36, 1) var(--row-delay, 0ms),
			opacity 0.42s ease var(--row-delay, 0ms),
			filter 0.45s ease var(--row-delay, 0ms),
			background-color 0.2s ease;
	}

	.ml-lyric-row.is-d1 {
		opacity: 0.44;
		filter: blur(1.4px);
	}

	.ml-lyric-row.is-d2 {
		opacity: 0.3;
		filter: blur(2.6px);
	}

	.ml-lyric-row.is-d3 {
		opacity: 0.2;
		filter: blur(4px);
	}

	.ml-lyrics-scroll.no-blur .ml-lyric-row {
		filter: blur(0px) !important;
	}

	.ml-lyrics-scroll.is-scrolling .ml-lyric-row,
	.ml-lyric-row:hover {
		filter: blur(0px);
		opacity: 0.85;
		transition-delay: 0ms;
	}

	.ml-lyric-row.is-active {
		opacity: 1;
		transform: scale(1);
		filter: blur(0px);
		transition-delay: 0ms;
	}

	.ml-lyric-roman {
		color: rgba(var(--lyric-ink-rgb, 255, 255, 255), 0.56);
	}

	.ml-lyric-trans {
		color: rgba(var(--lyric-ink-rgb, 255, 255, 255), 0.78);
	}

	.ml-plain {
		color: rgba(var(--lyric-ink-rgb, 255, 255, 255), 0.76);
	}

	.ml-lyric-row.is-active .ml-plain {
		color: rgb(var(--lyric-ink-rgb, 255, 255, 255));
		text-shadow: 0 0 24px rgba(var(--lyric-ink-rgb, 255, 255, 255), 0.22);
	}

	/* Soft-feathered 60fps word sweep + MeiloX damped spring lift (-4px) + long-note glow */
	.ml-word {
		display: inline-block;
		white-space: pre-wrap;
		background-image: linear-gradient(
			90deg,
			rgb(var(--lyric-ink-rgb, 255, 255, 255)) 0%,
			rgb(var(--lyric-ink-rgb, 255, 255, 255)) var(--fill, 0%),
			rgba(var(--lyric-ink-rgb, 255, 255, 255), 0.34) calc(var(--fill, 0%) + 12%),
			rgba(var(--lyric-ink-rgb, 255, 255, 255), 0.34) 100%
		);
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
		transform: translate3d(0, var(--lift, 0px), 0);
		filter: drop-shadow(0 0 var(--glow, 0px) rgba(var(--lyric-ink-rgb, 255, 255, 255), var(--glow-a, 0)));
		will-change: transform;
	}

	.ml-word-inline {
		background-image: linear-gradient(
			90deg,
			rgb(var(--lyric-ink-rgb, 255, 255, 255)) 0%,
			rgb(var(--lyric-ink-rgb, 255, 255, 255)) var(--fill, 0%),
			rgba(var(--lyric-ink-rgb, 255, 255, 255), 0.4) calc(var(--fill, 0%) + 12%),
			rgba(var(--lyric-ink-rgb, 255, 255, 255), 0.4) 100%
		);
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
	}

	@media (prefers-reduced-motion: reduce) {
		.ml-lyric-row {
			transition: none !important;
		}
	}
</style>
