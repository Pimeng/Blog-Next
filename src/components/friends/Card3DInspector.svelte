<script lang="ts">
	import type { Card3DStepState } from "./card3d-physics";
	import FriendCardFaceContent from "./FriendCardFaceContent.svelte";
	import { isLatinOnly, resolveHref } from "./helpers";
	import type { AccentColor, StarFriend, ThicknessSlice } from "./types";
	import { ENTER_DURATION } from "./types";

	export let pickedFriend: StarFriend;
	export let pickedAccent: AccentColor;
	export let thicknessSlices: readonly ThicknessSlice[];
	export let card3d: Card3DStepState;
	export let pickedCardH: number;
	export let closeStartGlare: number;
	export let closeDuration: number;
	export let isBackFacing: boolean;
	export let isCardRestingFlat: boolean;
	export let backdropEl: HTMLDivElement | undefined = undefined;

	export let onRelease: () => void;
	export let onBackdropPointerMove: (e: PointerEvent) => void;
	export let onCardPointerDown: (e: PointerEvent) => void;
	export let onCardPointerMove: (e: PointerEvent) => void;
	export let onCardPointerUp: (e: PointerEvent) => void;
	export let onVisitClick: (e: MouseEvent, friend: StarFriend) => void;
</script>

<!-- svelte-ignore a11y-click-events-have-key-events -->
<!-- svelte-ignore a11y-no-static-element-interactions -->
<div
	bind:this={backdropEl}
	on:click={onRelease}
	on:pointermove={onBackdropPointerMove}
	class="fixed inset-0 z-[90]"
>
	<!-- Constant-radius blur veil animated purely via GPU opacity -> locked 60/120fps! -->
	<div
		aria-hidden="true"
		style="opacity: {card3d.backdropAlpha.toFixed(3)};"
		class="star-backdrop-veil pointer-events-none absolute inset-0"
	></div>
	<!-- Native-resolution FLIP Flight Container: pure integer translate at scale=1 when open (zero blur!) -->
	<div
		data-3d-flight
		style="
			width: {card3d.pickedCardW}px;
			height: {pickedCardH}px;
			font-size: {(card3d.pickedCardW / 25).toFixed(3)}px;
			perspective: {isCardRestingFlat ? 'none' : `${Math.round(card3d.pickedCardW * 2.65)}px`};
			transform: {isCardRestingFlat
				? `translate3d(${Math.round(card3d.cardPosX - card3d.pickedCardW / 2)}px, ${Math.round(card3d.cardPosY - pickedCardH / 2)}px, 0)`
				: `translate3d(${(card3d.cardPosX - card3d.pickedCardW / 2).toFixed(2)}px, ${(card3d.cardPosY - pickedCardH / 2).toFixed(2)}px, 0) scale(${card3d.cardScale.toFixed(4)}) rotate(${card3d.cardRotZ.toFixed(2)}deg)`};
			opacity: {card3d.cardOpacity.toFixed(3)};
		"
		class="star-3d-flight"
	>
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div
			role="dialog"
			aria-modal="true"
			tabindex="-1"
			aria-label={`${pickedFriend.title} 3D 名片`}
			data-3d-card
			data-pickup-phase={card3d.pickupPhase}
			data-rot-y={card3d.rotY.toFixed(1)}
			data-vel-y={card3d.velY.toFixed(0)}
			on:click|stopPropagation
			on:pointerdown={onCardPointerDown}
			on:pointermove={onCardPointerMove}
			on:pointerup={onCardPointerUp}
			on:pointercancel={onCardPointerUp}
			style="
				transform: {isCardRestingFlat
					? isBackFacing
						? 'rotateY(180deg)'
						: 'none'
					: `translateZ(-4.5px) rotateX(${card3d.rotX.toFixed(2)}deg) rotateY(${card3d.rotY.toFixed(2)}deg)`};
				--card-accent: {pickedAccent.main};
				--card-accent-soft: {pickedAccent.soft};
				--glare-x: {card3d.glareX.toFixed(2)}%;
				--glare-y: {card3d.glareY.toFixed(2)}%;
				--glare-start: {closeStartGlare.toFixed(3)};
				--glare-in-duration: {ENTER_DURATION}s;
				--glare-out-duration: {closeDuration}s;
			"
			class="star-3d-card"
			class:is-dragging={card3d.isDragging}
			class:is-resting-flat={isCardRestingFlat}
		>
			<!-- Solid Moire-Free 3D Card Slab Thickness Slices -->
			{#each thicknessSlices as slice}
				<div
					aria-hidden="true"
					class="star-3d-slice"
					class:is-mid={slice.tone === "mid"}
					class:is-glow={slice.tone === "glow"}
					class:is-core={slice.tone === "core"}
					style="transform: translateZ({slice.z}px);"
				></div>
			{/each}

			<!-- FRONT FACE -->
			<div
				class="star-3d-face star-card-surface star-3d-front"
				class:pointer-events-none={isBackFacing}
				aria-hidden={isBackFacing}
			>
				<div
					class="star-3d-glare"
					class:is-glare-entering={card3d.pickupPhase === "entering"}
					class:is-glare-closing={card3d.pickupPhase === "closing"}
					aria-hidden="true"
				></div>

				<FriendCardFaceContent
					friend={pickedFriend}
					heading={true}
					lazy={false}
					hasFooterAction={true}
				>
					<div slot="footer-right" class="star-footer-right">
						{#if pickedFriend.tags && pickedFriend.tags.length > 0}
							<div
								class="star-card-tags star-card-tags-end star-picked-tags"
								class:is-tags-entering={card3d.pickupPhase === "entering"}
								class:is-tags-closing={card3d.pickupPhase === "closing"}
							>
								{#each pickedFriend.tags as tag}
									<span class="star-card-tag">{tag}</span>
								{/each}
							</div>
						{/if}

						<a
							href={resolveHref(pickedFriend.siteurl)}
							target="_blank"
							rel="noopener noreferrer"
							aria-label={`访问 ${pickedFriend.title}`}
							title={`访问 ${pickedFriend.title}`}
							data-visit-arrow
							class="star-visit-arrow group/arrow"
							class:is-arrow-entering={card3d.pickupPhase === "entering"}
							class:is-arrow-closing={card3d.pickupPhase === "closing"}
							on:click={(e) => onVisitClick(e, pickedFriend)}
						>
							<svg
								class="star-visit-arrow-icon transition-transform duration-200 group-hover/arrow:translate-x-0.5 group-hover/arrow:-translate-y-0.5"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2.3"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<path d="M7 17L17 7M9 7h8v8" />
							</svg>
						</a>
					</div>
				</FriendCardFaceContent>
			</div>

			<!-- BACK FACE: Friend Description Showcase -->
			<div
				class="star-3d-face star-card-surface star-3d-back"
				class:pointer-events-none={!isBackFacing}
				aria-hidden={!isBackFacing}
			>
				<div
					class="star-3d-glare"
					class:is-glare-entering={card3d.pickupPhase === "entering"}
					class:is-glare-closing={card3d.pickupPhase === "closing"}
					aria-hidden="true"
				></div>
				<div class="star-3d-grid-bg" aria-hidden="true"></div>

				<svg
					aria-hidden="true"
					class="star-back-orbit pointer-events-none"
					viewBox="0 0 200 200"
					fill="none"
					stroke="currentColor"
				>
					<circle cx="100" cy="100" r="82" stroke-width="1" stroke-dasharray="4 6" />
					<circle cx="100" cy="100" r="56" stroke-width="1.2" />
					<ellipse cx="100" cy="100" rx="92" ry="34" transform="rotate(-24 100 100)" stroke-width="1" />
					<circle cx="156" cy="68" r="4" fill="currentColor" />
				</svg>

				<div class="star-card-top">
					<div class="star-back-head">
						<span class="star-back-bar"></span>
						<span class="star-back-title truncate">
							{pickedFriend.title}
						</span>
					</div>
				</div>

				<!-- Centerpiece Description -->
				<div class="star-back-body">
					<div class="star-back-label">简介</div>
					<p
						class="star-back-desc line-clamp-3"
						class:is-latin-desc={isLatinOnly(pickedFriend.desc)}
					>
						{pickedFriend.desc || "这位茶友很神秘，还没有写下简介。"}
					</p>
				</div>

				<div class="star-card-footer">
					<span class="star-card-back-url truncate">
						{resolveHref(pickedFriend.siteurl)}
					</span>
					<a
						href={resolveHref(pickedFriend.siteurl)}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={`访问 ${pickedFriend.title}`}
						title={`访问 ${pickedFriend.title}`}
						data-visit-arrow
						class="star-visit-arrow group/arrow"
						class:is-arrow-entering={card3d.pickupPhase === "entering"}
						class:is-arrow-closing={card3d.pickupPhase === "closing"}
						on:click={(e) => onVisitClick(e, pickedFriend)}
					>
						<svg
							class="star-visit-arrow-icon transition-transform duration-200 group-hover/arrow:translate-x-0.5 group-hover/arrow:-translate-y-0.5"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2.3"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M7 17L17 7M9 7h8v8" />
						</svg>
					</a>
				</div>
			</div>
		</div>
	</div>
</div>

<style>
	/* Constant-blur GPU-composited backdrop veil */
	.star-backdrop-veil {
		background-color: rgba(5, 6, 11, 0.72);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		will-change: opacity;
	}

	:global(.is-mobile-cosmos) .star-backdrop-veil {
		background-color: rgba(5, 6, 11, 0.82);
		backdrop-filter: blur(4px);
		-webkit-backdrop-filter: blur(4px);
	}

	/* FLIP 2D Flight Container + 3D Perspective Viewport */
	.star-3d-flight {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: center center;
		pointer-events: none;
	}

	.star-back-orbit {
		position: absolute;
		right: -1.6em;
		top: -1.6em;
		width: 11em;
		height: 11em;
		color: var(--card-accent, #ee7c37);
		opacity: 0.15;
	}

	.star-back-head {
		display: flex;
		align-items: center;
		gap: 0.4em;
		min-width: 0;
	}

	.star-back-bar {
		width: 0.22em;
		height: 0.75em;
		border-radius: 9999px;
		background: var(--card-accent, #ee7c37);
		flex-shrink: 0;
	}

	.star-back-title {
		font-size: 0.68em;
		font-weight: 600;
		color: rgba(255, 255, 255, 0.84);
	}

	.star-back-body {
		position: relative;
		z-index: 10;
		margin: auto 0;
		padding: 0.5em 0;
	}

	.star-back-label {
		font-size: 0.62em;
		font-weight: 500;
		color: color-mix(in srgb, var(--card-accent, #ee7c37) 88%, transparent);
		margin-bottom: 0.45em;
	}

	.star-back-desc {
		font-size: 0.92em;
		line-height: 1.55;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.93);
	}

	.star-back-desc.is-latin-desc {
		font-family: var(--font-display);
		letter-spacing: 0.03em;
	}

	.star-3d-card {
		position: relative;
		width: 100%;
		height: 100%;
		transform-style: preserve-3d;
		cursor: grab;
		touch-action: none;
		pointer-events: auto;
	}

	.star-3d-card.is-dragging {
		cursor: grabbing;
	}

	.star-3d-slice {
		pointer-events: none;
		position: absolute;
		inset: 0.5px;
		border-radius: 1em;
		border: none;
		outline: 1px solid transparent;
		background: linear-gradient(145deg, #2b2b3c 0%, #1d1d2a 100%);
		backface-visibility: visible;
		-webkit-backface-visibility: visible;
	}

	.star-3d-slice.is-mid {
		background: linear-gradient(145deg, #35354a 0%, #242434 100%);
	}

	.star-3d-slice.is-glow {
		background: color-mix(in srgb, var(--card-accent, #ee7c37) 42%, #2c2c3f);
	}

	.star-3d-slice.is-core {
		background: color-mix(in srgb, var(--card-accent, #ee7c37) 78%, #ffffff 10%);
	}

	.star-3d-face {
		position: absolute;
		inset: 0;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
	}

	.star-3d-front {
		transform: translateZ(4.5px);
	}

	.star-3d-back {
		transform: rotateY(180deg) translateZ(4.5px);
		background: linear-gradient(
			145deg,
			rgba(26, 25, 38, 0.98) 0%,
			rgba(15, 16, 24, 0.99) 100%
		);
	}

	.star-3d-card.is-resting-flat .star-3d-slice {
		visibility: hidden;
	}

	.star-3d-card.is-resting-flat .star-3d-front {
		transform: none;
	}

	.star-3d-card.is-resting-flat .star-3d-back {
		transform: rotateY(180deg);
	}

	.star-3d-glare {
		pointer-events: none;
		position: absolute;
		inset: 0;
		background: radial-gradient(
			circle at var(--glare-x, 50%) var(--glare-y, 35%),
			rgba(255, 255, 255, 0.16) 0%,
			var(--card-accent-soft, rgba(238, 124, 55, 0.12)) 26%,
			transparent 62%
		);
		mix-blend-mode: screen;
		opacity: 1;
	}

	.star-3d-glare.is-glare-entering {
		animation: star-glare-fade-in var(--glare-in-duration, 0.52s) cubic-bezier(0.22, 0.88, 0.2, 1) forwards;
	}

	.star-3d-glare.is-glare-closing {
		animation: star-glare-fade-out var(--glare-out-duration, 0.48s) cubic-bezier(0.25, 0.1, 0.25, 1) forwards;
	}

	@keyframes star-glare-fade-in {
		0% {
			opacity: 0;
		}
		100% {
			opacity: 1;
		}
	}

	@keyframes star-glare-fade-out {
		0% {
			opacity: var(--glare-start, 1);
		}
		45% {
			opacity: calc(var(--glare-start, 1) * 0.58);
		}
		82% {
			opacity: calc(var(--glare-start, 1) * 0.16);
		}
		100% {
			opacity: 0;
		}
	}

	/* Clean Circular Bottom-Right Visit Arrow (proportional em) */
	.star-visit-arrow {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.95em;
		height: 1.95em;
		border-radius: 9999px;
		background: var(--card-accent, #ee7c37);
		color: #ffffff;
		box-shadow: 0 0.3em 0.9em -0.15em var(--card-accent, #ee7c37);
		transition:
			transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
			filter 0.18s ease;
		flex-shrink: 0;
	}

	.star-visit-arrow-icon {
		width: 0.88em;
		height: 0.88em;
	}

	.star-visit-arrow:hover {
		transform: scale(1.08);
		filter: brightness(1.08);
	}

	.star-visit-arrow:active {
		transform: scale(0.94);
	}

	.star-visit-arrow.is-arrow-entering {
		pointer-events: none;
		animation: star-arrow-in var(--glare-in-duration, 0.58s) cubic-bezier(0.22, 0.9, 0.25, 1) forwards;
	}

	.star-visit-arrow.is-arrow-closing {
		pointer-events: none;
		animation: star-arrow-out var(--glare-out-duration, 0.56s) cubic-bezier(0.25, 0.1, 0.25, 1) forwards;
	}

	@keyframes star-arrow-in {
		0%,
		20% {
			opacity: 0;
			transform: scale(0.76);
		}
		100% {
			opacity: 1;
			transform: scale(1);
		}
	}

	@keyframes star-arrow-out {
		0% {
			opacity: 1;
			transform: scale(1);
		}
		68%,
		100% {
			opacity: 0;
			transform: scale(0.76);
		}
	}

	.star-picked-tags.is-tags-entering {
		animation: star-tags-in var(--glare-in-duration, 0.58s) cubic-bezier(0.22, 0.9, 0.25, 1) forwards;
	}

	.star-picked-tags.is-tags-closing {
		animation: star-tags-out var(--glare-out-duration, 0.56s) cubic-bezier(0.22, 0.9, 0.25, 1) forwards;
	}

	@keyframes star-tags-in {
		0%,
		10% {
			transform: translate3d(2.5em, 0, 0);
		}
		100% {
			transform: translate3d(0, 0, 0);
		}
	}

	@keyframes star-tags-out {
		0% {
			transform: translate3d(0, 0, 0);
		}
		82%,
		100% {
			transform: translate3d(2.5em, 0, 0);
		}
	}

	:global(html:not(.dark)) .star-backdrop-veil {
		background-color: rgba(28, 25, 23, 0.34);
	}

	:global(html:not(.dark)) .star-3d-slice {
		background: linear-gradient(145deg, #ebe4da 0%, #dcd3c6 100%);
	}

	:global(html:not(.dark)) .star-3d-slice.is-mid {
		background: linear-gradient(145deg, #f3ede5 0%, #e4dbd0 100%);
	}

	:global(html:not(.dark)) .star-3d-slice.is-glow {
		background: color-mix(in srgb, var(--card-accent, #df6c27) 44%, #e8e0d5);
	}

	:global(html:not(.dark)) .star-3d-back {
		background: linear-gradient(
			145deg,
			rgba(255, 253, 250, 0.98) 0%,
			rgba(246, 240, 233, 0.99) 100%
		);
	}

	:global(html:not(.dark)) .star-back-orbit {
		opacity: 0.22;
	}

	:global(html:not(.dark)) .star-back-title {
		color: rgba(28, 25, 23, 0.82);
	}

	:global(html:not(.dark)) .star-back-label {
		color: color-mix(in srgb, var(--card-accent, #df6c27) 78%, #1c1917 22%);
	}

	:global(html:not(.dark)) .star-back-desc {
		color: rgba(28, 25, 23, 0.88);
	}

	:global(html:not(.dark)) .star-3d-glare {
		background: radial-gradient(
			circle at var(--glare-x, 50%) var(--glare-y, 35%),
			rgba(255, 255, 255, 0.52) 0%,
			color-mix(in srgb, var(--card-accent, #df6c27) 14%, transparent) 28%,
			transparent 64%
		);
		mix-blend-mode: normal;
	}
</style>
