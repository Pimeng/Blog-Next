<script lang="ts">
	import { formatWeekRange, parseCourseName } from "@/utils/schedule/compute";
	import type { FullDayGroup } from "@/utils/schedule/types";
	import ScheduleEmptyDaysAccordion from "./ScheduleEmptyDaysAccordion.svelte";

	export let activeDays: FullDayGroup[] = [];
	export let emptyDays: FullDayGroup[] = [];
	export let emptyOpen = false;
</script>

<!-- Full Semester Timetable Grouped Naturally by Weekday -->
<div class="space-y-3">
	{#each activeDays as { dayName, isToday, entries }}
		<section class="tea-card overflow-hidden">
			<div class="px-4 py-2.5 bg-[var(--bg-subtle)]/70 border-b border-[var(--border)] flex items-center justify-between">
				<div class="flex items-center gap-2">
					<span
						class="w-1.5 h-4 rounded-full"
						class:bg-[var(--accent-vivid)]={isToday}
						class:bg-[var(--slate-vivid)]={!isToday}
					></span>
					<h2 class="text-sm font-bold text-[var(--ink)]">{dayName}</h2>
				</div>
				<span class="font-mono text-xs text-[var(--ink-muted)]">
					{entries.length} 个安排
				</span>
			</div>

			<div class="divide-y divide-[var(--border)]">
				{#each entries as { course, schedule, timeRange }}
					<div class="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
						<div class="font-mono text-xs font-semibold text-[var(--slate)] sm:w-24 shrink-0">
							{timeRange}
						</div>

						<div class="flex-1 min-w-0">
							<div class="flex items-center gap-1.5 flex-wrap">
								<span class="text-sm font-bold text-[var(--ink)]">
									{parseCourseName(course.courseName).mainName}
								</span>
								{#each parseCourseName(course.courseName).badges as badge}
									<span class="px-1.5 py-0.5 rounded text-[0.66rem] font-medium bg-[var(--sage-soft)] text-[var(--sage)] border border-[var(--sage-border)]">
										{badge}
									</span>
								{/each}
								<span class="px-1.5 py-0.5 rounded font-mono text-[0.66rem] bg-[var(--amber-soft)] text-[var(--amber)] border border-[var(--amber-border)]">
									{formatWeekRange(schedule)}
								</span>
							</div>
						</div>

						{#if schedule.room || schedule.teacher}
							<div class="text-xs text-[var(--ink-muted)] sm:text-right shrink-0">
								{schedule.room}{schedule.room && schedule.teacher ? " · " : ""}{schedule.teacher}
							</div>
						{/if}
					</div>
				{/each}
			</div>
		</section>
	{/each}

	<ScheduleEmptyDaysAccordion
		prefixLabel="全学期无课日"
		days={emptyDays}
		showTodayMarker={false}
		bind:open={emptyOpen}
	/>
</div>
