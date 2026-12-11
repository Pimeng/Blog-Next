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
				{#each entries as { course, schedule, startStr, endStr }}
					<div class="px-3.5 sm:px-4 py-3 flex items-center gap-3 sm:gap-4">
						<!-- Left Time Rail -->
						<div class="w-12 sm:w-14 shrink-0 font-mono text-right leading-tight">
							<div class="text-xs sm:text-[0.82rem] font-bold text-[var(--slate)]">
								{startStr}
							</div>
							<div class="text-[0.68rem] text-[var(--ink-muted)] mt-0.5">
								{endStr}
							</div>
						</div>

						<!-- Vertical Divider -->
						<div class="w-0.5 self-stretch rounded-full bg-[var(--border-strong)] shrink-0"></div>

						<!-- Right: Course + Week Range + Location & Teacher -->
						<div class="flex-1 min-w-0">
							<div class="flex items-center gap-1.5 flex-wrap">
								<span class="text-sm font-bold leading-snug text-[var(--ink)]">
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
							{#if schedule.room || schedule.teacher}
								<p class="text-xs text-[var(--ink-muted)] mt-1 leading-snug">
									{schedule.room}{schedule.room && schedule.teacher ? " · " : ""}{schedule.teacher}
								</p>
							{/if}
						</div>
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
