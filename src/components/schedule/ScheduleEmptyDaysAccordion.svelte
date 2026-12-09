<script lang="ts">
	export let prefixLabel: string;
	export let days: Array<{ dayName: string; isToday: boolean }> = [];
	export let showTodayMarker = false;
	export let open = false;
</script>

{#if days.length > 0}
	<div class="tea-card bg-[var(--bg-subtle)]/40 overflow-hidden">
		<button
			type="button"
			on:click={() => (open = !open)}
			aria-expanded={open}
			class="w-full px-4 py-3 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer select-none flex items-center justify-between gap-2"
		>
			<span class="inline-flex items-center gap-2">
				<span class="w-1.5 h-1.5 rounded-full bg-[var(--sage-vivid)]"></span>
				<span>
					{prefixLabel}：<strong class="text-[var(--ink-secondary)] font-medium">{days.map((d) => d.dayName).join(" · ")}</strong>
				</span>
			</span>
			<span class="inline-flex items-center gap-1 text-[0.7rem] text-[var(--ink-faint)] shrink-0">
				<span>{open ? "收起" : `展开 (${days.length} 天)`}</span>
				<svg
					class="w-3.5 h-3.5 transition-transform duration-250"
					class:rotate-180={open}
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
				>
					<path d="M6 9l6 6 6-6" />
				</svg>
			</span>
		</button>
		<div class="tea-accordion-body" data-open={open}>
			<div class="tea-accordion-inner">
				<div class="px-4 pb-3 pt-2.5 border-t border-[var(--border)] flex flex-wrap gap-2">
					{#each days as { dayName, isToday }}
						<span class="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--sage-border)] text-xs text-[var(--sage)]">
							{dayName}{showTodayMarker && isToday ? "（今天）" : ""} · 无课程
						</span>
					{/each}
				</div>
			</div>
		</div>
	</div>
{/if}
