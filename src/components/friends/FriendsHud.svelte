<script lang="ts">
	import type { ApplyPhase, TntPhase } from "./types";
	import { MAX_ZOOM, MIN_ZOOM } from "./types";

	export let title: string;
	export let description: string;
	export let allTags: string[] = [];
	export let selectedTag = "all";
	export let viewMode: "cosmos" | "grid" = "cosmos";
	export let paused = false;
	export let tntPhase: TntPhase = "idle";
	export let isGathering = false;
	export let hasApplySection = true;
	export let applyPhase: ApplyPhase = "idle";
	export let camZoom = 1;
	export let zoomPercent = 100;
	export let applyBtnEl: HTMLButtonElement | null = null;
	export let viewToggleBtnEl: HTMLButtonElement | null = null;

	export let onSelectTag: (tag: string) => void;
	export let onTogglePause: () => void;
	export let onToggleViewMode: () => void;
	export let onOpenApply: () => void;
	export let onStepZoom: (factor: number) => void;
	export let onResetZoom: () => void;
</script>

<!-- Top Floating HUD -->
<header class="star-hud-header relative z-20 tea-shell pt-4 sm:pt-5 pb-3 flex flex-wrap items-start justify-between gap-3 sm:gap-4 pointer-events-none">
	<div class="pointer-events-auto space-y-2 max-w-xl w-full sm:w-auto min-w-0">
		<h1 class="star-hud-title text-xl sm:text-2xl font-bold tracking-tight">
			{title}
		</h1>
		{#if description}
			<p class="star-hud-desc text-xs sm:text-[0.82rem]">
				{description}
			</p>
		{/if}

		{#if allTags.length > 0}
			<div class="flex flex-nowrap sm:flex-wrap items-center gap-1.5 pt-0.5 overflow-x-auto sm:overflow-visible tea-no-scrollbar">
				<button
					type="button"
					on:click={() => onSelectTag("all")}
					class="star-hud-pill shrink-0 whitespace-nowrap"
					class:is-active={selectedTag === "all"}
				>
					全部
				</button>
				{#each allTags as tag}
					<button
						type="button"
						on:click={() => onSelectTag(tag)}
						class="star-hud-pill shrink-0 whitespace-nowrap"
						class:is-active={selectedTag === tag}
					>
						{tag}
					</button>
				{/each}
			</div>
		{/if}
	</div>

	<!-- Top-Right Action Controls -->
	<div class="pointer-events-auto flex flex-wrap items-center gap-2">
		{#if viewMode === "cosmos"}
			<button
				type="button"
				on:click={onTogglePause}
				class="star-hud-btn"
				aria-pressed={paused}
			>
				{#if paused}
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
						<path d="M8 5v14l11-7z" />
					</svg>
					<span>继续漂流</span>
				{:else}
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
						<path d="M6 5h4v14H6zM14 5h4v14h-4z" />
					</svg>
					<span>暂停</span>
				{/if}
			</button>
		{/if}

		<button
			type="button"
			bind:this={viewToggleBtnEl}
			on:click={onToggleViewMode}
			disabled={tntPhase === "priming" || isGathering}
			class="star-hud-btn"
			title={viewMode === "cosmos" ? "切换为总览视图" : "返回星空漂流"}
		>
			{#if viewMode === "cosmos"}
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<rect x="3" y="3" width="7" height="7" rx="1.5" />
					<rect x="14" y="3" width="7" height="7" rx="1.5" />
					<rect x="3" y="14" width="7" height="7" rx="1.5" />
					<rect x="14" y="14" width="7" height="7" rx="1.5" />
				</svg>
				<span>星图总览</span>
			{:else}
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M12 3l2.2 5.3L20 10l-4.5 3.6L17 19.5 12 16.3 7 19.5l1.5-5.9L4 10l5.8-1.7L12 3z" />
				</svg>
				<span>星空漂流</span>
			{/if}
		</button>

		{#if hasApplySection}
			<button
				type="button"
				bind:this={applyBtnEl}
				on:click={onOpenApply}
				class="star-hud-btn star-hud-btn-accent"
				class:invisible={applyPhase !== "idle"}
				class:pointer-events-none={applyPhase !== "idle"}
			>
				<span>申请友链</span>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M12 5v14M5 12h14" />
				</svg>
			</button>
		{/if}
	</div>
</header>

<!-- Bottom-Right Minimal Zoom Control -->
{#if viewMode === "cosmos"}
	<div class="relative z-20 tea-shell pb-5 pt-2 flex justify-end pointer-events-none">
		<div class="star-zoom-dock pointer-events-auto" role="group" aria-label="缩放控制">
			<button
				type="button"
				on:click={() => onStepZoom(1 / 1.25)}
				disabled={camZoom <= MIN_ZOOM + 0.01}
				class="star-zoom-btn"
				aria-label="缩小"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
					<path d="M5 12h14" />
				</svg>
			</button>
			<button
				type="button"
				on:click={onResetZoom}
				data-zoom-reset
				class="star-zoom-value"
				aria-label="重置缩放"
			>
				{zoomPercent}%
			</button>
			<button
				type="button"
				on:click={() => onStepZoom(1.25)}
				disabled={camZoom >= MAX_ZOOM - 0.01}
				class="star-zoom-btn"
				aria-label="放大"
			>
				<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
					<path d="M12 5v14M5 12h14" />
				</svg>
			</button>
		</div>
	</div>
{/if}

<style>
	.star-hud-title {
		color: #ffffff;
	}

	.star-hud-desc {
		color: rgba(255, 255, 255, 0.6);
	}

	.star-hud-pill {
		padding: 0.25rem 0.7rem;
		border-radius: 9999px;
		font-size: 0.74rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.72);
		background: rgba(255, 255, 255, 0.08);
		border: 1px solid rgba(255, 255, 255, 0.13);
		backdrop-filter: blur(10px);
		cursor: pointer;
		transition:
			color 0.18s ease,
			background-color 0.18s ease,
			border-color 0.18s ease;
	}

	.star-hud-pill:hover {
		color: #ffffff;
		border-color: rgba(238, 124, 55, 0.55);
		background: rgba(238, 124, 55, 0.18);
	}

	.star-hud-pill.is-active {
		color: #ffffff;
		background: #ee7c37;
		border-color: #ee7c37;
		box-shadow: 0 4px 16px -4px rgba(238, 124, 55, 0.55);
	}

	.star-hud-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		height: 2.1rem;
		padding: 0 0.85rem;
		border-radius: 0.65rem;
		font-size: 0.76rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.84);
		background: rgba(255, 255, 255, 0.08);
		border: 1px solid rgba(255, 255, 255, 0.14);
		backdrop-filter: blur(12px);
		cursor: pointer;
		transition:
			color 0.18s ease,
			background-color 0.18s ease,
			border-color 0.18s ease;
	}

	.star-hud-btn:hover {
		color: #ffffff;
		background: rgba(255, 255, 255, 0.15);
		border-color: rgba(255, 255, 255, 0.28);
	}

	.star-hud-btn-accent {
		background: rgba(238, 124, 55, 0.2);
		border-color: rgba(238, 124, 55, 0.45);
		color: #ffd5b8;
	}

	.star-hud-btn-accent:hover {
		background: #ee7c37;
		border-color: #ee7c37;
		color: #ffffff;
	}

	.star-zoom-dock {
		display: inline-flex;
		align-items: center;
		gap: 0.125rem;
		padding: 0.2rem;
		border-radius: 0.75rem;
		background: rgba(18, 18, 28, 0.72);
		border: 1px solid rgba(255, 255, 255, 0.14);
		backdrop-filter: blur(12px);
		box-shadow: 0 10px 28px -10px rgba(0, 0, 0, 0.65);
	}

	.star-zoom-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 0.5rem;
		color: rgba(255, 255, 255, 0.78);
		cursor: pointer;
		transition: all 0.16s ease;
	}

	.star-zoom-btn:hover:not(:disabled) {
		color: #ffffff;
		background: rgba(255, 255, 255, 0.12);
	}

	.star-zoom-btn:disabled {
		opacity: 0.32;
		cursor: default;
	}

	.star-zoom-value {
		min-width: 3.1rem;
		height: 1.75rem;
		padding: 0 0.35rem;
		border-radius: 0.5rem;
		font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
		font-size: 0.72rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.86);
		cursor: pointer;
		transition: all 0.16s ease;
	}

	.star-zoom-value:hover {
		color: #ffffff;
		background: rgba(255, 255, 255, 0.12);
	}

	:global(.is-mobile-cosmos) .star-hud-header {
		background: linear-gradient(
			to bottom,
			rgba(11, 13, 23, 0.84) 0%,
			rgba(11, 13, 23, 0.56) 72%,
			transparent 100%
		);
		padding-bottom: 1.15rem;
	}

	:global(html:not(.dark) .is-mobile-cosmos) .star-hud-header {
		background: linear-gradient(
			to bottom,
			rgba(250, 248, 245, 0.9) 0%,
			rgba(250, 248, 245, 0.62) 72%,
			transparent 100%
		);
	}

	@media (max-width: 639px) {
		.star-hud-pill {
			padding: 0.36rem 0.82rem;
			min-height: 2.1rem;
			font-size: 0.78rem;
		}

		.star-hud-btn {
			height: 2.35rem;
			padding: 0 0.9rem;
			font-size: 0.78rem;
		}

		.star-zoom-btn {
			width: 2.35rem;
			height: 2.35rem;
		}

		.star-zoom-value {
			min-width: 3.35rem;
			height: 2.35rem;
			font-size: 0.76rem;
		}
	}

	:global(.is-mobile-cosmos) .star-hud-pill,
	:global(.is-mobile-cosmos) .star-hud-btn,
	:global(.is-mobile-cosmos) .star-zoom-dock {
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
		background: rgba(18, 19, 30, 0.84);
	}

	:global(.is-mobile-cosmos) .star-hud-pill.is-active {
		background: #ee7c37;
	}

	:global(.is-mobile-cosmos) .star-hud-btn-accent {
		background: rgba(238, 124, 55, 0.28);
	}

	:global(html:not(.dark)) .star-hud-title {
		color: #1c1917;
	}

	:global(html:not(.dark)) .star-hud-desc {
		color: #6b6259;
	}

	:global(html:not(.dark)) .star-hud-pill {
		color: #544d47;
		background: rgba(255, 255, 255, 0.78);
		border-color: rgba(28, 25, 23, 0.11);
		box-shadow: 0 2px 10px -4px rgba(28, 25, 23, 0.08);
	}

	:global(html:not(.dark)) .star-hud-pill:hover {
		color: #c95d1c;
		border-color: rgba(223, 108, 39, 0.42);
		background: rgba(238, 124, 55, 0.12);
	}

	:global(html:not(.dark)) .star-hud-pill.is-active {
		color: #ffffff;
		background: #df6c27;
		border-color: #df6c27;
		box-shadow: 0 4px 14px -4px rgba(223, 108, 39, 0.48);
	}

	:global(html:not(.dark)) .star-hud-btn {
		color: #3d3732;
		background: rgba(255, 255, 255, 0.8);
		border-color: rgba(28, 25, 23, 0.12);
		box-shadow: 0 2px 10px -4px rgba(28, 25, 23, 0.08);
	}

	:global(html:not(.dark)) .star-hud-btn:hover {
		color: #1c1917;
		background: rgba(255, 255, 255, 0.96);
		border-color: rgba(28, 25, 23, 0.22);
	}

	:global(html:not(.dark)) .star-hud-btn-accent {
		background: rgba(223, 108, 39, 0.13);
		border-color: rgba(223, 108, 39, 0.36);
		color: #c95d1c;
	}

	:global(html:not(.dark)) .star-hud-btn-accent:hover {
		background: #df6c27;
		border-color: #df6c27;
		color: #ffffff;
	}

	:global(html:not(.dark)) .star-zoom-dock {
		background: rgba(255, 255, 255, 0.84);
		border-color: rgba(28, 25, 23, 0.12);
		box-shadow: 0 8px 24px -10px rgba(28, 25, 23, 0.18);
	}

	:global(html:not(.dark)) .star-zoom-btn {
		color: #544d47;
	}

	:global(html:not(.dark)) .star-zoom-btn:hover:not(:disabled) {
		color: #1c1917;
		background: rgba(28, 25, 23, 0.07);
	}

	:global(html:not(.dark)) .star-zoom-value {
		color: #3d3732;
	}

	:global(html:not(.dark)) .star-zoom-value:hover {
		color: #1c1917;
		background: rgba(28, 25, 23, 0.07);
	}
</style>
