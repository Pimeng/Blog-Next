<script lang="ts">
	import { DAY_NAMES, type ScheduleData } from "@/utils/schedule/types";

	export let currentWeek = 1;
	export let currentDay = 1;
	export let scheduleData: ScheduleData | null = null;
	export let viewMode: "today" | "week" | "full" = "today";
	export let showCompletedCourses = false;
	export let hasCompletedToday = false;
	export let prefersReducedMotion = false;
</script>

<section class="tea-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
	<div>
		<div class="flex items-center gap-2.5">
			<h1 class="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
				皮梦的课程表
			</h1>
			<span class="px-2 py-0.5 rounded-md font-mono text-xs font-semibold bg-[var(--slate-soft)] text-[var(--slate)] border border-[var(--slate-border)]">
				第 {currentWeek} 周 · {DAY_NAMES[currentDay - 1]}
			</span>
		</div>
		{#if scheduleData}
			<p class="text-xs text-[var(--ink-muted)] mt-1">
				{scheduleData.config.tableName} · 共 {scheduleData.sources.length} 门课程 · 第 1-{scheduleData.config.maxWeek} 周
			</p>
		{/if}
	</div>

	<!-- Controls -->
	<div class="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
		{#if viewMode === "today" && hasCompletedToday}
			<button
				type="button"
				on:click={() => (showCompletedCourses = !showCompletedCourses)}
				class="h-9 sm:h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer self-start sm:self-auto"
				class:border-[var(--accent-vivid)]={showCompletedCourses}
				class:bg-[var(--accent-soft)]={showCompletedCourses}
				class:text-[var(--accent)]={showCompletedCourses}
				class:border-[var(--border)]={!showCompletedCourses}
				class:bg-[var(--bg-subtle)]={!showCompletedCourses}
				class:text-[var(--ink-secondary)]={!showCompletedCourses}
			>
				{showCompletedCourses ? "已显示已上" : "显示已上"}
			</button>
		{/if}

		<div class="relative grid grid-cols-3 w-full sm:w-auto bg-[var(--bg-subtle)] border border-[var(--border)] rounded-xl p-1">
			<span
				aria-hidden="true"
				class="absolute top-1 bottom-1 left-1 rounded-lg bg-[var(--surface)] shadow-[var(--shadow-xs)] border border-[var(--border)]"
				style:width="calc((100% - 0.5rem) / 3)"
				style:transform={viewMode === "today"
					? "translateX(0)"
					: viewMode === "week"
						? "translateX(100%)"
						: "translateX(200%)"}
				style:transition={prefersReducedMotion
					? "none"
					: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)"}
			></span>

			<button
				type="button"
				on:click={() => (viewMode = "today")}
				aria-pressed={viewMode === "today"}
				class="relative z-10 px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-semibold transition-colors cursor-pointer"
				class:text-[var(--accent)]={viewMode === "today"}
				class:text-[var(--ink-secondary)]={viewMode !== "today"}
			>
				今日
			</button>
			<button
				type="button"
				on:click={() => (viewMode = "week")}
				aria-pressed={viewMode === "week"}
				class="relative z-10 px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-semibold transition-colors cursor-pointer"
				class:text-[var(--accent)]={viewMode === "week"}
				class:text-[var(--ink-secondary)]={viewMode !== "week"}
			>
				本周
			</button>
			<button
				type="button"
				on:click={() => (viewMode = "full")}
				aria-pressed={viewMode === "full"}
				class="relative z-10 px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-semibold transition-colors cursor-pointer"
				class:text-[var(--accent)]={viewMode === "full"}
				class:text-[var(--ink-secondary)]={viewMode !== "full"}
			>
				完整课表
			</button>
		</div>
	</div>
</section>
