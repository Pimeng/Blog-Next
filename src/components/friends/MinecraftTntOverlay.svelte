<script lang="ts">
	import type { TntVisualState } from "./types";

	export let tnt: TntVisualState;
	export let fxCanvasEl: HTMLCanvasElement | undefined = undefined;
</script>

<!-- Minecraft 3D Pixel TNT Priming Block (Fixed Viewport Overlay -> Always Centered on Mobile!) -->
{#if tnt.phase === "priming"}
	<div
		class="mc-tnt-stage pointer-events-none fixed inset-0 z-[85] flex items-center justify-center"
		style={tnt.clipTop > 0 ? `clip-path: inset(${tnt.clipTop}px 0 0 0);` : ""}
	>
		<div
			aria-hidden="true"
			class="mc-tnt-shadow"
			style="opacity: {tnt.shadowOpacity.toFixed(3)}; transform: translate3d({(tnt.posX * 0.65).toFixed(1)}px, 74px, 0) scale({tnt.shadowScale.toFixed(3)});"
		></div>
		<div
			class="mc-tnt-cube"
			class:is-tnt-flash={tnt.flashWhite}
			style="transform: translate3d({(tnt.posX + tnt.jitterX).toFixed(1)}px, {(tnt.posY + tnt.jitterY).toFixed(1)}px, 0) scale3d({tnt.scale.toFixed(3)}, {tnt.scale.toFixed(3)}, {tnt.scale.toFixed(3)}) rotateX({tnt.rotX.toFixed(1)}deg) rotateY({tnt.rotY.toFixed(1)}deg) rotateZ({tnt.rotZ.toFixed(1)}deg);"
		>
			{#each ["front", "back", "left", "right"] as side}
				<div class={`mc-tnt-face mc-tnt-${side}`}>
					<svg class="w-full h-full block" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
						<!-- Vanilla tnt_side: 4 vertical 4px-wide cylindrical red dynamite sticks -->
						{#each [0, 4, 8, 12] as sx}
							<rect x={sx} y="0" width="1" height="16" fill="#9c1b13" />
							<rect x={sx + 1} y="0" width="1" height="16" fill="#db3326" />
							<rect x={sx + 2} y="0" width="1" height="16" fill="#ec4b38" />
							<rect x={sx + 3} y="0" width="1" height="16" fill="#b82319" />
						{/each}
						<rect x="0" y="0" width="16" height="1" fill="#7d140e" fill-opacity="0.55" />
						<rect x="0" y="15" width="16" height="1" fill="#630f0a" fill-opacity="0.65" />
						<!-- Off-white paper wrapper band with subtle stick-seam shading -->
						<rect x="0" y="5" width="16" height="6" fill="#f2efe8" />
						{#each [0, 4, 8, 12] as sx}
							<rect x={sx} y="5" width="1" height="6" fill="#ddd7cc" />
						{/each}
						<rect x="0" y="5" width="16" height="1" fill="#d6d0c4" />
						<rect x="0" y="10" width="16" height="1" fill="#ccc5b8" />
						<!-- Pixelated "TNT" lettering -->
						<rect x="2" y="6" width="3" height="1" fill="#18181c" />
						<rect x="3" y="7" width="1" height="3" fill="#18181c" />
						<rect x="6" y="6" width="1" height="4" fill="#18181c" />
						<rect x="7" y="7" width="1" height="1" fill="#18181c" />
						<rect x="8" y="8" width="1" height="1" fill="#18181c" />
						<rect x="9" y="6" width="1" height="4" fill="#18181c" />
						<rect x="11" y="6" width="3" height="1" fill="#18181c" />
						<rect x="12" y="7" width="1" height="3" fill="#18181c" />
					</svg>
				</div>
			{/each}
			<div class="mc-tnt-face mc-tnt-top">
				<svg class="w-full h-full block" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
					<!-- Vanilla tnt_top: 12 perimeter 4x4 dynamite stick tops + 8x8 dark center fuse pit -->
					<rect width="16" height="16" fill="#82150e" />
					{#each [0, 4, 8, 12] as sy}
						{#each [0, 4, 8, 12] as sx}
							{#if sx === 0 || sx === 12 || sy === 0 || sy === 12}
								<rect x={sx} y={sy} width="4" height="4" fill="#921810" />
								<rect x={sx + 1} y={sy} width="2" height="4" fill="#c9291d" />
								<rect x={sx} y={sy + 1} width="4" height="2" fill="#c9291d" />
								<rect x={sx + 1} y={sy + 1} width="2" height="2" fill="#e64534" />
								<rect x={sx + 2} y={sy + 2} width="1" height="1" fill="#b02016" />
								<rect x={sx + 1} y={sy + 1} width="1" height="1" fill="#f26652" />
							{/if}
						{/each}
					{/each}
					<!-- Central 8x8 recessed dark gunpowder & tangled fuse cavity -->
					<rect x="4" y="4" width="8" height="8" fill="#1c191e" />
					<rect x="5" y="5" width="6" height="6" fill="#2b282e" />
					<rect x="6" y="6" width="4" height="4" fill="#161418" />
					<!-- Pixelated coiled gray/white fuses converging into the center -->
					<rect x="5" y="5" width="2" height="1" fill="#706c68" />
					<rect x="9" y="5" width="2" height="1" fill="#9a958d" />
					<rect x="5" y="10" width="2" height="1" fill="#8e8982" />
					<rect x="10" y="9" width="1" height="2" fill="#6e6a66" />
					<rect x="6" y="6" width="2" height="1" fill="#b9b4aa" />
					<rect x="8" y="7" width="2" height="1" fill="#d8d3c8" />
					<rect x="6" y="8" width="2" height="1" fill="#cfc9be" />
					<rect x="7" y="7" width="2" height="2" fill="#ede8dd" />
					<rect x="7" y="9" width="2" height="1" fill="#9c9790" />
				</svg>
			</div>
			<div class="mc-tnt-face mc-tnt-bottom">
				<svg class="w-full h-full block" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
					<!-- Vanilla tnt_bottom: complete 4x4 grid of all 16 bundled red dynamite stick bottoms -->
					<rect width="16" height="16" fill="#75120c" />
					{#each [0, 4, 8, 12] as sy}
						{#each [0, 4, 8, 12] as sx}
							<rect x={sx} y={sy} width="4" height="4" fill="#87160f" />
							<rect x={sx + 1} y={sy} width="2" height="4" fill="#bf251a" />
							<rect x={sx} y={sy + 1} width="4" height="2" fill="#bf251a" />
							<rect x={sx + 1} y={sy + 1} width="2" height="2" fill="#d93829" />
							<rect x={sx + 2} y={sy + 2} width="1" height="1" fill="#9c1b13" />
						{/each}
					{/each}
				</svg>
			</div>
		</div>
	</div>
{/if}

<!-- Explosion Flash + Pixel Smoke / Debris Fixed Viewport Overlay Canvas -->
{#if tnt.blastFlashAlpha > 0.005}
	<div
		aria-hidden="true"
		class="mc-blast-flash pointer-events-none fixed inset-0 z-[84]"
		style="opacity: {tnt.blastFlashAlpha.toFixed(3)};"
	></div>
{/if}
<canvas
	bind:this={fxCanvasEl}
	aria-hidden="true"
	class="pointer-events-none fixed inset-0 z-[86] w-full h-full"
	class:hidden={tnt.phase === "idle" && !tnt.fxHasContent}
></canvas>

<style>
	.mc-tnt-stage {
		perspective: 840px;
	}

	.mc-tnt-shadow {
		position: absolute;
		width: 130px;
		height: 36px;
		border-radius: 9999px;
		background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.72) 0%, transparent 72%);
	}

	.mc-tnt-cube {
		--tnt-size: clamp(104px, 12vw, 132px);
		--tnt-half: calc(var(--tnt-size) / 2);
		position: relative;
		width: var(--tnt-size);
		height: var(--tnt-size);
		transform-style: preserve-3d;
	}

	.mc-tnt-face {
		position: absolute;
		inset: 0;
		image-rendering: pixelated;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
	}

	/* Directional voxel lighting via ::before (never uses CSS filter, keeping preserve-3d intact) */
	.mc-tnt-face::before {
		content: "";
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.mc-tnt-face::after {
		content: "";
		position: absolute;
		inset: 0;
		background: #ffffff;
		opacity: 0;
		pointer-events: none;
	}

	.mc-tnt-cube.is-tnt-flash .mc-tnt-face::after {
		opacity: 0.98;
	}

	.mc-tnt-front {
		transform: translateZ(var(--tnt-half));
	}

	.mc-tnt-back {
		transform: rotateY(180deg) translateZ(var(--tnt-half));
	}

	.mc-tnt-back::before {
		background: rgba(0, 0, 0, 0.14);
	}

	.mc-tnt-right {
		transform: rotateY(90deg) translateZ(var(--tnt-half));
	}

	.mc-tnt-right::before {
		background: rgba(0, 0, 0, 0.24);
	}

	.mc-tnt-left {
		transform: rotateY(-90deg) translateZ(var(--tnt-half));
	}

	.mc-tnt-left::before {
		background: rgba(0, 0, 0, 0.12);
	}

	.mc-tnt-top {
		transform: rotateX(90deg) translateZ(var(--tnt-half));
	}

	.mc-tnt-top::before {
		background: rgba(255, 255, 255, 0.08);
	}

	.mc-tnt-bottom {
		transform: rotateX(-90deg) translateZ(var(--tnt-half));
	}

	.mc-tnt-bottom::before {
		background: rgba(0, 0, 0, 0.36);
	}

	.mc-blast-flash {
		background: radial-gradient(
			circle at 50% 50%,
			rgba(255, 255, 255, 0.92) 0%,
			rgba(255, 255, 255, 0.34) 30%,
			transparent 66%
		);
	}
</style>
