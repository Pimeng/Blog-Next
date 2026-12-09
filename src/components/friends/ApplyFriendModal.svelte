<script lang="ts">
	import { onDestroy } from "svelte";
	import { portalToBody } from "./helpers";
	import type { ApplyPhase } from "./types";

	export let applyBtnEl: HTMLButtonElement | null = null;
	export let prefersReducedMotion = false;
	export let applyPhase: ApplyPhase = "idle";

	let applyBackdropEl: HTMLDivElement | null = null;
	let applySheetEl: HTMLDivElement | null = null;
	let applyFlipDx = 0;
	let applyFlipDy = 0;
	let applyFlipSx = 0.14;
	let applyFlipSy = 0.06;
	let applyBtnW = 104;
	let applyBtnH = 34;
	let applyTimerId: number | null = null;

	function computeApplyFlipFromButton(): void {
		const vw = document.documentElement.clientWidth || window.innerWidth || 1280;
		const vh = document.documentElement.clientHeight || window.innerHeight || 720;
		const backdropRect = applyBackdropEl?.getBoundingClientRect();
		const centerX = backdropRect
			? backdropRect.left + backdropRect.width / 2
			: vw / 2;
		const centerY = backdropRect
			? backdropRect.top + backdropRect.height / 2
			: vh / 2;
		const modalW = applySheetEl?.offsetWidth || Math.min(vw * 0.95, 1440);
		const modalH = applySheetEl?.offsetHeight || vh * 0.92;
		const rect = applyBtnEl?.getBoundingClientRect();
		if (!rect || rect.width <= 0 || rect.height <= 0) {
			applyFlipDx = vw * 0.35;
			applyFlipDy = -vh * 0.38;
			applyFlipSx = 0.14;
			applyFlipSy = 0.06;
			return;
		}
		applyBtnW = rect.width;
		applyBtnH = rect.height;
		applyFlipDx = rect.left + rect.width / 2 - centerX;
		applyFlipDy = rect.top + rect.height / 2 - centerY;
		applyFlipSx = Math.max(0.05, Math.min(0.5, rect.width / modalW));
		applyFlipSy = Math.max(0.02, Math.min(0.35, rect.height / modalH));
	}

	function lockBodyScroll(): void {
		const scrollbarW = window.innerWidth - document.documentElement.clientWidth;
		if (scrollbarW > 0) {
			document.body.style.paddingRight = `${scrollbarW}px`;
		}
		document.body.style.overflow = "hidden";
	}

	function unlockBodyScroll(): void {
		document.body.style.overflow = "";
		document.body.style.paddingRight = "";
	}

	export function open(): void {
		if (applyPhase === "open" || applyPhase === "opening-start") return;
		if (applyTimerId !== null) {
			window.clearTimeout(applyTimerId);
			applyTimerId = null;
		}
		lockBodyScroll();
		computeApplyFlipFromButton();

		if (prefersReducedMotion) {
			applyPhase = "open";
			return;
		}

		applyPhase = "opening-start";
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				if (applyPhase === "opening-start") {
					applyPhase = "open";
				}
			});
		});
	}

	export function close(): void {
		if (applyPhase === "idle" || applyPhase === "closing") return;
		if (applyTimerId !== null) {
			window.clearTimeout(applyTimerId);
			applyTimerId = null;
		}
		computeApplyFlipFromButton();

		if (prefersReducedMotion) {
			applyPhase = "idle";
			unlockBodyScroll();
			return;
		}

		applyPhase = "closing";
		applyTimerId = window.setTimeout(() => {
			applyTimerId = null;
			applyPhase = "idle";
			unlockBodyScroll();
		}, 540);
	}

	onDestroy(() => {
		if (applyTimerId !== null) {
			window.clearTimeout(applyTimerId);
			applyTimerId = null;
		}
		if (typeof document !== "undefined" && applyPhase !== "idle") {
			unlockBodyScroll();
		}
	});
</script>

<!-- Apply Friend Link Flip-Expand Sub-Page Modal (always mounted so Astro slot stays intact) -->
<!-- svelte-ignore a11y-click-events-have-key-events -->
<!-- svelte-ignore a11y-no-static-element-interactions -->
<div
	bind:this={applyBackdropEl}
	use:portalToBody
	class="star-apply-backdrop"
	class:is-visible={applyPhase !== "idle"}
	class:is-open={applyPhase === "open"}
	class:is-closing={applyPhase === "closing"}
	style="
		--apply-dx: {applyFlipDx}px;
		--apply-dy: {applyFlipDy}px;
		--apply-sx: {applyFlipSx};
		--apply-sy: {applyFlipSy};
		--apply-btn-w: {applyBtnW}px;
		--apply-btn-h: {applyBtnH}px;
	"
	role="dialog"
	aria-modal="true"
	aria-hidden={applyPhase === "idle"}
	aria-label="申请友链"
	on:click={(e) => {
		if (e.target === e.currentTarget) close();
	}}
>
	<div
		bind:this={applySheetEl}
		class="star-apply-sheet"
		class:is-opening-start={applyPhase === "opening-start"}
		class:is-open={applyPhase === "open"}
		class:is-closing={applyPhase === "closing"}
	>
		<!-- Back Face (shown at rotateY(180deg) when leaving/landing on the button) -->
		<div class="star-apply-btn-face" aria-hidden="true">
			<div class="star-apply-btn-face-label">
				<span>申请友链</span>
				<svg class="star-apply-btn-face-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M12 5v14M5 12h14" />
				</svg>
			</div>
		</div>

		<!-- Front Face (the actual sub-page modal shown at rotateY(0deg)) -->
		<div class="star-apply-page-face">
			<div class="star-apply-header">
				<div class="flex items-center gap-3 min-w-0">
					<span class="w-2.5 h-6 rounded-full bg-[var(--accent-vivid)] shrink-0"></span>
					<h2 class="text-xl sm:text-2xl font-bold text-[var(--ink)] leading-tight truncate">
						申请友链
					</h2>
				</div>
				<button
					type="button"
					on:click={close}
					aria-label="关闭申请友链"
					title="关闭（Esc）"
					class="star-apply-close"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
						<path d="M18 6L6 18M6 6l12 12" />
					</svg>
				</button>
			</div>

			<div class="star-apply-body">
				<slot />
			</div>
		</div>
	</div>
</div>

<style>
	.star-apply-backdrop {
		position: fixed;
		inset: 0;
		z-index: 9990;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		background-color: rgba(6, 8, 15, 0);
		backdrop-filter: blur(0px);
		-webkit-backdrop-filter: blur(0px);
		visibility: hidden;
		pointer-events: none;
		transition:
			background-color 0.36s ease,
			backdrop-filter 0.36s ease,
			-webkit-backdrop-filter 0.36s ease;
	}

	.star-apply-backdrop.is-visible {
		visibility: visible;
	}

	.star-apply-backdrop.is-open {
		pointer-events: auto;
		background-color: rgba(6, 8, 15, 0.72);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
	}

	.star-apply-backdrop.is-closing {
		pointer-events: none;
		background-color: rgba(6, 8, 15, 0);
		backdrop-filter: blur(0px);
		-webkit-backdrop-filter: blur(0px);
		transition:
			background-color 0.32s ease,
			backdrop-filter 0.32s ease,
			-webkit-backdrop-filter 0.32s ease;
	}

	.star-apply-sheet {
		position: relative;
		width: min(95vw, 1440px);
		height: auto;
		max-height: 92dvh;
		display: flex;
		flex-direction: column;
		transform-style: preserve-3d;
		will-change: transform;
		transform: translate3d(var(--apply-dx, 0px), var(--apply-dy, 0px), 0)
			perspective(1800px)
			rotateY(180deg)
			scale(var(--apply-sx, 0.14), var(--apply-sy, 0.06));
	}

	.star-apply-sheet.is-opening-start {
		transition: none;
		transform: translate3d(var(--apply-dx, 0px), var(--apply-dy, 0px), 0)
			perspective(1800px)
			rotateY(180deg)
			scale(var(--apply-sx, 0.14), var(--apply-sy, 0.06));
	}

	.star-apply-sheet.is-open {
		transform: translate3d(0, 0, 0)
			perspective(1800px)
			rotateY(0deg)
			scale(1, 1);
		transition: transform 0.62s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.star-apply-sheet.is-closing {
		transform: translate3d(var(--apply-dx, 0px), var(--apply-dy, 0px), 0)
			perspective(1800px)
			rotateY(180deg)
			scale(var(--apply-sx, 0.14), var(--apply-sy, 0.06));
		transition: transform 0.52s cubic-bezier(0.32, 0.72, 0, 1);
	}

	.star-apply-btn-face {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: calc(0.65rem / var(--apply-sx, 0.14)) / calc(0.65rem / var(--apply-sy, 0.06));
		border-style: solid;
		border-width: calc(1px / var(--apply-sy, 0.06)) calc(1px / var(--apply-sx, 0.14));
		border-color: #ee7c37;
		background: #ee7c37;
		color: #ffffff;
		box-sizing: border-box;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		transform: rotateY(180deg);
		overflow: hidden;
		pointer-events: none;
	}

	.star-apply-sheet.is-closing .star-apply-btn-face {
		background: rgba(238, 124, 55, 0.2);
		border-color: rgba(238, 124, 55, 0.45);
		color: #ffd5b8;
	}

	.star-apply-btn-face-label {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: calc(0.4rem / var(--apply-sy, 0.06));
		font-size: calc(0.76rem / var(--apply-sy, 0.06));
		font-weight: 500;
		line-height: 1;
		white-space: nowrap;
		transform: scaleX(calc(var(--apply-sy, 0.06) / var(--apply-sx, 0.14)));
	}

	.star-apply-btn-face-icon {
		width: calc(0.875rem / var(--apply-sy, 0.06));
		height: calc(0.875rem / var(--apply-sy, 0.06));
		flex-shrink: 0;
	}

	.star-apply-page-face {
		position: relative;
		width: 100%;
		height: auto;
		max-height: 92dvh;
		display: flex;
		flex-direction: column;
		border-radius: 1.25rem;
		border: 1px solid var(--border-strong);
		background-color: var(--bg);
		box-shadow:
			0 28px 80px -16px rgba(0, 0, 0, 0.65),
			0 0 0 1px rgba(255, 255, 255, 0.04);
		overflow: hidden;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		transform: rotateY(0deg);
	}

	.star-apply-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid var(--border);
		background-color: var(--surface);
		flex-shrink: 0;
	}

	@media (min-width: 640px) {
		.star-apply-header {
			padding: 1.35rem 2.25rem;
		}
	}

	.star-apply-close {
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 9999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: var(--ink-secondary);
		background-color: var(--bg-subtle);
		border: 1px solid var(--border);
		cursor: pointer;
		flex-shrink: 0;
		transition:
			color 0.16s ease,
			background-color 0.16s ease,
			border-color 0.16s ease,
			transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.star-apply-close:hover {
		color: var(--accent);
		background-color: var(--accent-soft);
		border-color: var(--accent-border);
		transform: rotate(90deg);
	}

	.star-apply-close:active {
		transform: rotate(90deg) scale(0.92);
	}

	.star-apply-body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 1.25rem;
	}

	@media (min-width: 640px) {
		.star-apply-body {
			padding: 2.25rem;
		}
	}

	:global(html:not(.dark)) .star-apply-btn-face {
		border-color: #df6c27;
		background: #df6c27;
		color: #ffffff;
	}

	:global(html:not(.dark)) .star-apply-sheet.is-closing .star-apply-btn-face {
		background: rgba(223, 108, 39, 0.13);
		border-color: rgba(223, 108, 39, 0.36);
		color: #c95d1c;
	}

	:global(html:not(.dark)) .star-apply-backdrop.is-open {
		background-color: rgba(28, 25, 23, 0.36);
	}

	:global(html:not(.dark)) .star-apply-page-face {
		box-shadow:
			0 24px 64px -18px rgba(28, 25, 23, 0.24),
			0 0 0 1px rgba(28, 25, 23, 0.06);
	}
</style>
