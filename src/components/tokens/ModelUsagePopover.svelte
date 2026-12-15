<script lang="ts">
	import { onDestroy, type Snippet } from "svelte";

	let { model, merged = false, children }: { model: string; merged?: boolean; children: Snippet } = $props();

	const panelId = $props.id();
	const edge = 8;
	const gap = 4;
	let trigger: HTMLButtonElement;
	let panel: HTMLDivElement;
	let open = $state(false);
	let opensAbove = $state(false);
	let pinned = false;
	let closeTimer: ReturnType<typeof setTimeout> | undefined;

	function positionPanel() {
		const viewport = window.visualViewport;
		const left = viewport?.offsetLeft ?? 0;
		const top = viewport?.offsetTop ?? 0;
		const right = left + (viewport?.width ?? document.documentElement.clientWidth);
		const bottom = top + (viewport?.height ?? document.documentElement.clientHeight);
		const anchor = trigger.getBoundingClientRect();

		if (anchor.bottom < top || anchor.top > bottom) {
			panel.hidePopover();
			return;
		}

		panel.style.maxWidth = `${Math.max(0, right - left - edge * 2)}px`;
		const height = panel.scrollHeight + panel.offsetHeight - panel.clientHeight;
		const below = bottom - anchor.bottom - edge - gap;
		const above = anchor.top - top - edge - gap;
		const showAbove = height > below && above > below;

		opensAbove = showAbove;
		panel.style.maxHeight = `${Math.max(0, showAbove ? above : below)}px`;
		const labelLeft = trigger.parentElement?.getBoundingClientRect().left ?? anchor.left;
		panel.style.left = `${Math.max(left + edge, Math.min(labelLeft, right - panel.offsetWidth - edge))}px`;
		panel.style.top = `${showAbove ? anchor.top - gap - panel.offsetHeight : anchor.bottom + gap}px`;
	}

	function show() {
		clearTimeout(closeTimer);
		if (panel.matches(":popover-open")) return;
		panel.showPopover({ source: trigger });
		positionPanel();
	}

	function scheduleClose() {
		clearTimeout(closeTimer);
		if (pinned) return;
		closeTimer = setTimeout(() => {
			if (!panel.matches(":hover, :focus-within") && !trigger.matches(":hover, :focus-visible")) {
				panel.hidePopover();
			}
		}, 150);
	}

	function toggle(event: MouseEvent) {
		event.preventDefault();
		if (pinned && panel.matches(":popover-open")) {
			panel.hidePopover();
		} else {
			pinned = true;
			show();
		}
	}

	function handleToggle(event: ToggleEvent) {
		open = event.newState === "open";
		if (!open) {
			clearTimeout(closeTimer);
			pinned = false;
		}
	}

	function dismissOutside(event: PointerEvent) {
		const path = event.composedPath();
		if (!path.includes(trigger) && !path.includes(panel)) panel.hidePopover();
	}

	$effect(() => {
		if (!open) return;
		const viewport = window.visualViewport;
		window.addEventListener("scroll", positionPanel, { passive: true });
		window.addEventListener("resize", positionPanel);
		document.addEventListener("pointerdown", dismissOutside, true);
		viewport?.addEventListener("scroll", positionPanel);
		viewport?.addEventListener("resize", positionPanel);
		return () => {
			window.removeEventListener("scroll", positionPanel);
			window.removeEventListener("resize", positionPanel);
			document.removeEventListener("pointerdown", dismissOutside, true);
			viewport?.removeEventListener("scroll", positionPanel);
			viewport?.removeEventListener("resize", positionPanel);
		};
	});

	onDestroy(() => clearTimeout(closeTimer));
</script>

<button
	bind:this={trigger}
	class="model-alias-trigger"
	class:is-merged={merged}
	type="button"
	aria-label={merged ? `查看 ${model} 的合并来源与参考定价` : `查看 ${model} 的模型 ID 与参考定价`}
	aria-expanded={open}
	aria-haspopup="dialog"
	popovertarget={panelId}
	onclick={toggle}
	onpointerenter={(event) => { if (event.pointerType === "mouse") show(); }}
	onpointerleave={(event) => { if (event.pointerType === "mouse") scheduleClose(); }}
	onfocus={() => { if (trigger.matches(":focus-visible")) show(); }}
	onblur={scheduleClose}
>
	<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
		<circle cx="12" cy="12" r="9" />
		{#if merged}
			<path d="M12 7.5v5.25m0 3.5h.01" />
		{:else}
			<path d="M12 16v-4.5m0-3.5h.01" />
		{/if}
	</svg>
</button>

<div
	bind:this={panel}
	class="model-alias-panel"
	class:opens-above={opensAbove}
	id={panelId}
	popover="auto"
	role="dialog"
	aria-label={merged ? `${model} 的合并明细与参考定价` : `${model} 的模型信息与参考定价`}
	tabindex="0"
	ontoggle={handleToggle}
	onpointerenter={() => clearTimeout(closeTimer)}
	onpointerleave={(event) => { if (event.pointerType === "mouse") scheduleClose(); }}
	onfocusout={scheduleClose}
>
	{@render children()}
</div>

<style>
	.model-alias-trigger {
		display: inline-grid;
		width: 1.5rem;
		height: 1.5rem;
		flex: none;
		place-items: center;
		border-radius: 50%;
		color: var(--ink-muted);
		cursor: pointer;
	}

	.model-alias-trigger:is(:hover, :focus-visible, [aria-expanded="true"]) {
		background: var(--bg-subtle);
		color: var(--ink);
	}

	.model-alias-trigger.is-merged {
		color: var(--amber);
	}

	.model-alias-trigger.is-merged:is(:hover, :focus-visible, [aria-expanded="true"]) {
		background: var(--amber-soft);
		color: var(--amber);
	}

	.model-alias-trigger:focus-visible {
		outline: 2px solid var(--accent-vivid);
	}

	.model-alias-panel {
		position: fixed;
		inset: auto;
		width: 30rem;
		margin: 0;
		overflow: auto;
		overscroll-behavior: contain;
		padding: 0.75rem;
		border: 1px solid var(--border-strong);
		border-radius: 0.55rem;
		background: var(--surface);
		box-shadow: var(--shadow-md);
		color: var(--ink);
		font-size: 0.75rem;
		font-weight: 400;
		opacity: 0;
		transform: translateY(-0.3rem);
		pointer-events: none;
		transition: opacity 150ms ease, transform 150ms ease, display 150ms allow-discrete, overlay 150ms allow-discrete;
	}

	.model-alias-panel.opens-above {
		transform: translateY(0.3rem);
	}

	.model-alias-panel:popover-open {
		opacity: 1;
		transform: translateY(0);
		pointer-events: auto;
	}

	@starting-style {
		.model-alias-panel:popover-open {
			opacity: 0;
			transform: translateY(-0.3rem);
		}

		.model-alias-panel.opens-above:popover-open {
			transform: translateY(0.3rem);
		}
	}

	@media (pointer: coarse) {
		.model-alias-trigger {
			width: 2.75rem;
			height: 2.75rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.model-alias-panel {
			transition: none;
		}
	}
</style>
