<script lang="ts">
	import { onDestroy, onMount } from "svelte";
	import {
		calculateCurrentWeekAndDay,
		cleanCourseName,
		getCurrentScheduleStatus,
	} from "@/utils/schedule/compute";
	import { loadScheduleData } from "@/utils/schedule/data";
	import { DAY_NAMES, type ScheduleData } from "@/utils/schedule/types";

	let scheduleData: ScheduleData | null = null;
	let loading = true;
	let currentWeek = 1;
	let currentDay = 1;
	let currentTimeMinutes = 0;
	let timer: ReturnType<typeof setInterval> | null = null;

	function refreshTime() {
		if (!scheduleData) return;
		const timeState = calculateCurrentWeekAndDay(scheduleData);
		currentWeek = timeState.currentWeek;
		currentDay = timeState.currentDay;
		currentTimeMinutes = timeState.currentTimeMinutes;
	}

	onMount(() => {
		loadScheduleData()
			.then((data) => {
				scheduleData = data;
				refreshTime();
			})
			.catch((error) => {
				console.error("Failed to load schedule data:", error);
			})
			.finally(() => {
				loading = false;
			});
		timer = setInterval(refreshTime, 60000);
	});

	onDestroy(() => {
		if (timer) clearInterval(timer);
	});

	$: status = scheduleData
		? getCurrentScheduleStatus(
				scheduleData,
				currentWeek,
				currentDay,
				currentTimeMinutes,
			)
		: null;
</script>

<a
	href="/schedule/"
	class="tea-card tea-card-interactive group block p-5 relative overflow-hidden"
>
	<div class="flex items-center justify-between gap-2 mb-3">
		<div class="flex items-center gap-1.5 min-w-0">
			<span
				class="w-2 h-2 rounded-full shrink-0"
				class:bg-[var(--rose-vivid)]={status?.type === "current"}
				class:animate-pulse={status?.type === "current"}
				class:bg-[var(--amber-vivid)]={status?.type === "upcoming"}
				class:bg-[var(--sage-vivid)]={status?.type === "no-class" || status?.type === "finished"}
				class:bg-[var(--ink-faint)]={loading}
			></span>
			<span class="text-xs font-semibold text-[var(--ink-secondary)] whitespace-nowrap truncate">
				{scheduleData ? `课表 · 第${currentWeek}周 ${DAY_NAMES[currentDay - 1]}` : "课表"}
			</span>
		</div>
		<span
			class="text-xs font-medium text-[var(--sage)] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform"
		>
			详情
			<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M9 18l6-6-6-6"></path>
			</svg>
		</span>
	</div>

	{#if loading}
		<div class="py-3 flex items-center gap-2 text-xs text-[var(--ink-muted)]">
			<span class="w-3.5 h-3.5 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin"></span>
			<span>正在读取皮梦的课表…</span>
		</div>
	{:else if !status}
		<p class="text-sm text-[var(--ink-muted)]">暂时无法获取课表</p>
	{:else if status.type === "current"}
		<div class="space-y-2">
			<div class="flex items-baseline justify-between gap-2">
				<p class="text-base font-bold text-[var(--ink)] truncate">
					正在上 · {cleanCourseName(status.course.courseName)}
				</p>
				<span class="font-mono text-xs text-[var(--warm)] shrink-0">
					{status.progress}%
				</span>
			</div>
			<p class="text-xs text-[var(--ink-muted)] flex flex-wrap items-center gap-x-2">
				<span class="font-mono">{status.timeLabel}</span>
				{#if status.schedule.room}
					<span>· {status.schedule.room}</span>
				{/if}
			</p>
			<div class="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
				<div
					class="h-full rounded-full bg-[var(--warm)] transition-all duration-500"
					style="width: {status.progress}%"
				></div>
			</div>
		</div>
	{:else if status.type === "upcoming"}
		<div class="space-y-1">
			<p class="text-base font-bold text-[var(--ink)] truncate">
				{status.minutesUntil < 60
					? `${status.minutesUntil} 分钟后上课`
					: `下节 · ${status.timeLabel.split("-")[0]}`}
			</p>
			<p class="text-xs text-[var(--ink-secondary)] truncate">
				{cleanCourseName(status.course.courseName)}
				{#if status.schedule.room}
					<span class="text-[var(--ink-muted)]"> · {status.schedule.room}</span>
				{/if}
			</p>
			<p class="text-[0.72rem] text-[var(--ink-muted)] pt-0.5">
				请在我没课的时候找我喵
			</p>
		</div>
	{:else if status.type === "no-class"}
		<div class="space-y-1">
			<p class="text-base font-bold text-[var(--ink)]">今天没课，随时可抓</p>
			<p class="text-xs text-[var(--ink-muted)]">
				皮梦今天全天空闲，来看看本周课表安排吧
			</p>
		</div>
	{:else}
		<div class="space-y-1">
			<p class="text-base font-bold text-[var(--ink)]">今日课程已全部结束</p>
			<p class="text-xs text-[var(--ink-muted)]">
				今天共 {status.totalToday} 节课已上完，现在有空喵~
			</p>
		</div>
	{/if}
</a>
