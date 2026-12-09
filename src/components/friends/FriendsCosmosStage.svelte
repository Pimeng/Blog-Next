<script lang="ts">
	import FriendCardFaceContent from "./FriendCardFaceContent.svelte";
	import { nonPassiveWheel } from "./helpers";
	import type { DriftState, StarFriend } from "./types";

	export let friends: readonly StarFriend[] = [];
	export let driftStates: readonly DriftState[] = [];
	export let viewMode: "cosmos" | "grid" = "cosmos";
	export let isMobile = false;
	export let driftBoxW = 340;
	export let driftBoxH = 168;
	export let camZoom = 1;
	export let nebulaShiftX1 = 0;
	export let nebulaShiftY1 = 0;
	export let nebulaShiftX2 = 0;
	export let nebulaShiftY2 = 0;
	export let nebulaScale = 1;
	export let isPanningSky = false;
	export let isPinching = false;
	export let hoveredIndex: number | null = null;

	export let bgViewportEl: HTMLDivElement | undefined = undefined;
	export let canvasEl: HTMLCanvasElement | undefined = undefined;
	export let skyLayerEl: HTMLDivElement | undefined = undefined;
	export let driftCardEls: Array<HTMLButtonElement | null> = [];

	export let onWheel: (e: WheelEvent) => void;
	export let onPointerDown: (e: PointerEvent) => void;
	export let onPointerMove: (e: PointerEvent) => void;
	export let onPointerUp: (e: PointerEvent) => void;
	export let onDriftCardClick: (idx: number, el: HTMLElement) => void;
	export let onBringCardToFront: (idx: number) => void;
</script>

<!-- Viewport-Clamped Sticky Starry Backdrop -->
<div class="pointer-events-none absolute inset-0 overflow-x-clip">
	<div
		bind:this={bgViewportEl}
		class="sticky top-0 w-full h-[100dvh] max-h-full overflow-hidden"
	>
		<div
			aria-hidden="true"
			class="star-nebula pointer-events-none absolute"
			style="transform: translate3d({nebulaShiftX1.toFixed(1)}px, {nebulaShiftY1.toFixed(1)}px, 0) scale({nebulaScale.toFixed(3)});"
		></div>
		{#if !isMobile}
			<div
				aria-hidden="true"
				class="star-nebula-deep pointer-events-none absolute"
				style="transform: translate3d({nebulaShiftX2.toFixed(1)}px, {nebulaShiftY2.toFixed(1)}px, 0) scale({nebulaScale.toFixed(3)});"
			></div>
		{/if}

		<canvas
			bind:this={canvasEl}
			aria-hidden="true"
			class="pointer-events-none absolute inset-0 w-full h-full"
		></canvas>
	</div>
</div>

<!-- 2D Toroidal Interactive Drift Field -->
{#if viewMode === "cosmos"}
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div
		bind:this={skyLayerEl}
		data-cosmos-sky
		data-zoom={camZoom.toFixed(3)}
		use:nonPassiveWheel={onWheel}
		on:pointerdown={onPointerDown}
		on:pointermove={onPointerMove}
		on:pointerup={onPointerUp}
		on:pointercancel={onPointerUp}
		class="star-sky-layer absolute inset-0 z-10 overflow-hidden"
		class:is-panning={isPanningSky}
	>
		{#each friends as friend, idx}
			{@const d = driftStates[idx]}
			{#if d}
				<button
					bind:this={driftCardEls[idx]}
					type="button"
					data-drift-card={idx}
					on:mouseenter={() => {
						if (!isPanningSky && !isPinching) {
							hoveredIndex = idx;
							onBringCardToFront(idx);
						}
					}}
					on:mouseleave={() => {
						if (hoveredIndex === idx) hoveredIndex = null;
					}}
					on:click={(e) => onDriftCardClick(idx, e.currentTarget)}
					style="
						width: {driftBoxW}px;
						height: {driftBoxH}px;
						font-size: {(driftBoxW / 25).toFixed(3)}px;
						z-index: {d.zOrder};
						--card-accent: {d.accent};
						--card-accent-soft: {d.accentSoft};
					"
					class="star-drift-card star-card-surface group text-left"
					aria-label={`拾起 ${friend.title} 的星际名片`}
				>
					<FriendCardFaceContent {friend} />
				</button>
			{/if}
		{/each}
	</div>
{/if}

<style>
	.star-nebula {
		inset: min(-35%, -220px);
		background-image:
			radial-gradient(ellipse 30% 28% at 30% 34%, rgba(238, 124, 55, 0.14), transparent 72%),
			radial-gradient(ellipse 28% 26% at 72% 32%, rgba(82, 191, 166, 0.12), transparent 72%),
			radial-gradient(ellipse 34% 28% at 52% 72%, rgba(116, 173, 217, 0.12), transparent 75%);
		will-change: transform;
	}

	.star-nebula-deep {
		inset: min(-35%, -220px);
		background-image:
			radial-gradient(ellipse 24% 22% at 66% 64%, rgba(234, 178, 78, 0.08), transparent 70%),
			radial-gradient(ellipse 26% 22% at 34% 68%, rgba(232, 122, 134, 0.08), transparent 70%);
		will-change: transform;
	}

	.star-sky-layer {
		cursor: grab;
		touch-action: none;
		isolation: isolate;
	}

	.star-sky-layer.is-panning {
		cursor: grabbing;
	}

	.star-sky-layer.is-panning .star-drift-card {
		cursor: grabbing;
	}

	/* Floating Drifting Business Card: dynamic 2-tier LOD */
	.star-drift-card {
		position: absolute;
		top: 0;
		left: 0;
		transform-origin: center center;
		contain: layout style paint;
		cursor: pointer;
		transition:
			border-color 0.2s ease,
			box-shadow 0.2s ease;
	}

	.star-drift-card:hover {
		border-color: var(--card-accent, #ee7c37);
		box-shadow:
			0 1.2em 2.9em -0.5em rgba(0, 0, 0, 0.9),
			0 0 2em -0.2em var(--card-accent-soft, rgba(238, 124, 55, 0.52)),
			inset 0 1px 0 rgba(255, 255, 255, 0.3);
	}

	:global(.is-mobile-cosmos) .star-nebula {
		inset: -15%;
		will-change: auto;
	}

	:global(html:not(.dark)) .star-nebula {
		background-image:
			radial-gradient(ellipse 32% 30% at 28% 32%, rgba(238, 124, 55, 0.14), transparent 72%),
			radial-gradient(ellipse 30% 28% at 74% 30%, rgba(47, 150, 128, 0.12), transparent 72%),
			radial-gradient(ellipse 36% 30% at 52% 74%, rgba(74, 130, 175, 0.12), transparent 75%);
	}

	:global(html:not(.dark)) .star-nebula-deep {
		background-image:
			radial-gradient(ellipse 26% 24% at 68% 62%, rgba(217, 149, 38, 0.1), transparent 70%),
			radial-gradient(ellipse 28% 24% at 32% 68%, rgba(217, 90, 105, 0.08), transparent 70%);
	}

	:global(html:not(.dark)) .star-drift-card:hover {
		border-color: color-mix(in srgb, var(--card-accent, #df6c27) 75%, #1c1917 15%);
		box-shadow:
			0 1.25em 2.75em -0.55em rgba(28, 25, 23, 0.22),
			0 0 1.85em -0.25em color-mix(in srgb, var(--card-accent, #df6c27) 36%, transparent),
			inset 0 1px 0 #ffffff;
	}
</style>
