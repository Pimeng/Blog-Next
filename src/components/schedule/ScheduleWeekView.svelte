<script lang="ts">
	import { parseCourseName } from "@/utils/schedule/compute";
	import type { DayGroup } from "@/utils/schedule/types";
	import ScheduleEmptyDaysAccordion from "./ScheduleEmptyDaysAccordion.svelte";

	export let activeDays: DayGroup[] = [];
	export let emptyDays: DayGroup[] = [];
	export let emptyOpen = false;
</script>

<div class="space-y-3">
	{#each activeDays as { dayName, isToday, courses }}
		<section
			class="tea-card overflow-hidden"
			class:border-[var(--accent-border)]={isToday}
		>
			<div class="px-4 py-2.5 bg-[var(--bg-subtle)]/70 border-b border-[var(--border)] flex items-center justify-between">
				<div class="flex items-center gap-2">
					<span
						class="w-1.5 h-4 rounded-full"
						class:bg-[var(--accent-vivid)]={isToday}
						class:bg-[var(--slate-vivid)]={!isToday}
					></span>
					<h2 class="text-sm font-bold text-[var(--ink)]">{dayName}</h2>
					{#if isToday}
						<span class="px-2 py-0.5 rounded-md text-[0.68rem] font-semibold bg-[var(--accent-vivid)] text-white">
							今天
						</span>
					{/if}
				</div>
				<span class="font-mono text-xs text-[var(--ink-muted)]">
					{courses.length} 节
				</span>
			</div>

			<div class="divide-y divide-[var(--border)]">
				{#each courses as { course, schedule, timeRange, isCurrent, progress, isCompleted }}
					<div
						class="relative px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
						class:opacity-60={isCompleted}
					>
						{#if isCurrent}
							<div
								class="absolute inset-y-0 left-0 bg-[var(--rose-soft)] pointer-events-none"
								style="width: {progress}%"
							></div>
						{/if}

						<div class="relative z-10 font-mono text-xs font-semibold text-[var(--slate)] sm:w-24 shrink-0">
							{timeRange}
						</div>

						<div class="relative z-10 flex-1 min-w-0">
							<div class="flex items-center gap-1.5 flex-wrap">
								<span class="text-sm font-bold text-[var(--ink)]">
									{parseCourseName(course.courseName).mainName}
								</span>
								{#each parseCourseName(course.courseName).badges as badge}
									<span class="px-1.5 py-0.5 rounded text-[0.66rem] font-medium bg-[var(--sage-soft)] text-[var(--sage)] border border-[var(--sage-border)]">
										{badge}
									</span>
								{/each}
							</div>
						</div>

						{#if schedule.room || schedule.teacher}
							<div class="relative z-10 text-xs text-[var(--ink-muted)] sm:text-right shrink-0">
								{schedule.room}{schedule.room && schedule.teacher ? " · " : ""}{schedule.teacher}
							</div>
						{/if}
					</div>
				{/each}
			</div>
		</section>
	{/each}

	<ScheduleEmptyDaysAccordion
		prefixLabel="本周无课日"
		days={emptyDays}
		showTodayMarker={true}
		bind:open={emptyOpen}
	/>
</div>
