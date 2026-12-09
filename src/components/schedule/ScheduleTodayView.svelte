<script lang="ts">
	import { parseCourseName } from "@/utils/schedule/compute";
	import type { CourseWithStatus } from "@/utils/schedule/types";

	export let todayCourses: CourseWithStatus[] = [];
	export let totalTodayCount = 0;
</script>

{#if todayCourses.length === 0}
	<div class="tea-card p-12 text-center space-y-2">
		<div class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[var(--sage-soft)] text-[var(--sage)] mx-auto mb-1">
			<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<path d="M5 13l4 4L19 7" />
			</svg>
		</div>
		<p class="text-lg font-bold text-[var(--ink)]">
			{totalTodayCount === 0 ? "皮梦今天没课哦" : "皮梦今天的课上完了哦"}
		</p>
		<p class="text-sm text-[var(--ink-muted)]">赶快去骚扰他（雾</p>
	</div>
{:else}
	<div class="tea-card divide-y divide-[var(--border)] overflow-hidden">
		{#each todayCourses as { course, schedule, startStr, endStr, isCurrent, progress, isCompleted }}
			<div
				class="relative px-5 py-4 flex items-center gap-4 sm:gap-5 transition-colors"
				class:opacity-60={isCompleted}
			>
				{#if isCurrent}
					<div
						class="absolute inset-y-0 left-0 bg-[var(--rose-soft)] pointer-events-none transition-all duration-500"
						style="width: {progress}%"
					></div>
				{/if}

				<!-- Time Rail -->
				<div class="relative z-10 w-14 shrink-0 font-mono text-right leading-tight">
					<div class="text-sm font-bold text-[var(--ink)]">{startStr}</div>
					<div class="text-[0.72rem] text-[var(--ink-muted)] mt-0.5">{endStr}</div>
				</div>

				<!-- Vertical Bar -->
				<div
					class="relative z-10 w-1 self-stretch rounded-full shrink-0"
					class:bg-[var(--rose-vivid)]={isCurrent}
					class:bg-[var(--amber-vivid)]={!isCurrent && !isCompleted}
					class:bg-[var(--border-strong)]={isCompleted}
				></div>

				<!-- Course Details -->
				<div class="relative z-10 flex-1 min-w-0">
					<div class="flex items-center gap-2 flex-wrap">
						<h3 class="text-base font-bold text-[var(--ink)]">
							{parseCourseName(course.courseName).mainName}
						</h3>
						{#each parseCourseName(course.courseName).badges as badge}
							<span class="px-1.5 py-0.5 rounded text-[0.68rem] font-medium bg-[var(--sage-soft)] text-[var(--sage)] border border-[var(--sage-border)]">
								{badge}
							</span>
						{/each}
					</div>
					{#if schedule.room || schedule.teacher}
						<p class="text-xs text-[var(--ink-muted)] mt-1">
							{schedule.room}{schedule.room && schedule.teacher ? " · " : ""}{schedule.teacher}
						</p>
					{/if}
				</div>

				<!-- Status Badge -->
				<div class="relative z-10 shrink-0">
					{#if isCurrent}
						<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--rose-vivid)] text-white">
							<span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
							{progress}%
						</span>
					{:else if isCompleted}
						<span class="px-2 py-0.5 rounded-full text-xs bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
							已结束
						</span>
					{:else}
						<span class="px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--amber-soft)] text-[var(--amber)] border border-[var(--amber-border)]">
							待开始
						</span>
					{/if}
				</div>
			</div>
		{/each}
	</div>
{/if}
