<script lang="ts">
	import SegmentedControl from "@/components/common/SegmentedControl.svelte";
	import { DAY_NAMES, type ScheduleData } from "@/utils/schedule/types";

	export let currentWeek = 1;
	export let currentDay = 1;
	export let scheduleData: ScheduleData | null = null;
	export let viewMode: "today" | "week" | "full" = "today";
	export let showCompletedCourses = false;
	export let hasCompletedToday = false;
	const scheduleViews = [
		{ id: "today", label: "今日" },
		{ id: "week", label: "本周" },
		{ id: "full", label: "完整课表" },
	] as const;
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

		<SegmentedControl class="w-full sm:w-auto" label="课表视图" options={scheduleViews} bind:value={viewMode} />
	</div>
</section>
