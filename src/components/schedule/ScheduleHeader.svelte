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

<header class="tea-card tea-tool-header">
	<div class="tea-tool-bar">
		<h1>皮梦的课程表</h1>
		<div class="tea-tool-meta">
			{#if scheduleData}
				<span class="px-1.5 py-0.5 rounded-md font-medium bg-[var(--slate-soft)] text-[var(--slate)]">
					第 {currentWeek} 周 · {DAY_NAMES[currentDay - 1]}
				</span>
				<span>{scheduleData.config.tableName} · {scheduleData.sources.length} 门课 · 共 {scheduleData.config.maxWeek} 周</span>
			{/if}
		</div>
		{#if viewMode === "today" && hasCompletedToday}
			<button
				type="button"
				on:click={() => (showCompletedCourses = !showCompletedCourses)}
				class="tea-tool-action"
				aria-pressed={showCompletedCourses}
			>
				{showCompletedCourses ? "隐藏已结束" : "显示已结束"}
			</button>
		{/if}
		<SegmentedControl class="tea-tool-switch" label="课表视图" options={scheduleViews} bind:value={viewMode} />
	</div>
</header>
