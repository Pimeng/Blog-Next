<script lang="ts">
	import type { LyricsPrefs } from "./lyrics-prefs";

	export let menuOpen = false;
	export let menuX = 0;
	export let menuY = 0;
	export let prefs: LyricsPrefs;
	export let collapsed = false;
	export let menuEl: HTMLDivElement | undefined = undefined;
	export let onUpdatePref: <K extends keyof LyricsPrefs>(
		key: K,
		value: LyricsPrefs[K],
	) => void;
	export let onResetPrefs: () => void;
	export let onToggleCollapsed: () => void;
	export let onClose: () => void;
</script>

<!-- Right-click Settings Menu -->
<div
	bind:this={menuEl}
	role="dialog"
	aria-label="竖排歌词设置"
	aria-hidden={!menuOpen}
	data-open={menuOpen}
	style="left: {menuX}px; top: {menuY}px;"
	class="tea-vlyrics-menu fixed z-[60] w-[248px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-md)] p-3.5 text-xs select-none"
>
	<div class="flex items-center justify-between pb-2 mb-2.5 border-b border-[var(--border)]">
		<span class="font-bold text-[var(--ink)] flex items-center gap-1.5">
			<span class="w-1.5 h-1.5 rounded-full bg-[var(--accent)]"></span>
			<span>歌词调节</span>
		</span>
		<button
			type="button"
			on:click={onResetPrefs}
			tabindex={menuOpen ? 0 : -1}
			class="text-[0.7rem] text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
		>
			重置默认
		</button>
	</div>

	<div class="space-y-3">
		<!-- Orientation mode selector -->
		<div class="flex items-center justify-between gap-2">
			<span class="text-[var(--ink-secondary)]">排版方向</span>
			<div class="inline-flex rounded-lg bg-[var(--bg-subtle)] p-0.5 border border-[var(--border)]">
				<button
					type="button"
					on:click={() => onUpdatePref("orientationMode", "auto")}
					tabindex={menuOpen ? 0 : -1}
					class="px-2 py-0.5 rounded-md text-[0.7rem] font-medium transition-colors cursor-pointer {prefs.orientationMode === 'auto' ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs' : 'text-[var(--ink-muted)]'}"
				>
					自动
				</button>
				<button
					type="button"
					on:click={() => onUpdatePref("orientationMode", "vertical")}
					tabindex={menuOpen ? 0 : -1}
					class="px-2 py-0.5 rounded-md text-[0.7rem] font-medium transition-colors cursor-pointer {prefs.orientationMode === 'vertical' ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs' : 'text-[var(--ink-muted)]'}"
				>
					纵向
				</button>
				<button
					type="button"
					on:click={() => onUpdatePref("orientationMode", "horizontal")}
					tabindex={menuOpen ? 0 : -1}
					class="px-2 py-0.5 rounded-md text-[0.7rem] font-medium transition-colors cursor-pointer {prefs.orientationMode === 'horizontal' ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs' : 'text-[var(--ink-muted)]'}"
				>
					横向
				</button>
			</div>
		</div>

		<!-- Font scale -->
		<label class="block space-y-1">
			<div class="flex items-center justify-between text-[var(--ink-secondary)]">
				<span>整体大小</span>
				<span class="font-mono text-[0.7rem] text-[var(--ink-muted)]">
					{Math.round(prefs.scale * 100)}%
				</span>
			</div>
			<input
				type="range"
				min="0.8"
				max="1.35"
				step="0.05"
				value={prefs.scale}
				on:input={(e) =>
					onUpdatePref("scale", Number.parseFloat((e.target as HTMLInputElement).value))}
				tabindex={menuOpen ? 0 : -1}
				class="w-full accent-[var(--accent)] cursor-pointer"
			/>
		</label>

		<!-- Time sync offset -->
		<label class="block space-y-1">
			<div class="flex items-center justify-between text-[var(--ink-secondary)]">
				<span>时间偏移</span>
				<span class="font-mono text-[0.7rem] text-[var(--ink-muted)]">
					{prefs.timeOffset > 0 ? `+${prefs.timeOffset.toFixed(1)}` : prefs.timeOffset.toFixed(1)}s
				</span>
			</div>
			<input
				type="range"
				min="-3"
				max="3"
				step="0.1"
				value={prefs.timeOffset}
				on:input={(e) =>
					onUpdatePref("timeOffset", Number.parseFloat((e.target as HTMLInputElement).value))}
				tabindex={menuOpen ? 0 : -1}
				class="w-full accent-[var(--accent)] cursor-pointer"
			/>
		</label>

		<p class="text-[0.68rem] text-[var(--ink-faint)]">
			提示：直接按住歌词拖动即可调整位置
		</p>
	</div>

	<div class="mt-3 pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2">
		<button
			type="button"
			on:click={onToggleCollapsed}
			tabindex={menuOpen ? 0 : -1}
			class="text-[0.72rem] text-[var(--ink-secondary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
		>
			{collapsed ? "展开歌词" : "收起歌词"}
		</button>
		<button
			type="button"
			on:click={onClose}
			tabindex={menuOpen ? 0 : -1}
			class="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-secondary)] hover:text-[var(--accent)] text-[0.72rem] font-medium transition-colors cursor-pointer"
		>
			完成
		</button>
	</div>
</div>

<style>
	.tea-vlyrics-menu {
		opacity: 0;
		transform: translateY(-6px) scale(0.95);
		visibility: hidden;
		pointer-events: none;
		transition:
			opacity 0.16s ease,
			transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
			visibility 0.16s ease;
	}

	.tea-vlyrics-menu[data-open="true"] {
		opacity: 1;
		transform: translateY(0) scale(1);
		visibility: visible;
		pointer-events: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		.tea-vlyrics-menu {
			transition: none !important;
		}
	}
</style>
