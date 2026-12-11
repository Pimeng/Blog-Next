<script lang="ts">
	import { onDestroy, onMount } from "svelte";
	import {
		calculateCurrentWeekAndDay,
		getFullScheduleByDay,
		getTodayCoursesWithStatus,
		getWeekCourses,
	} from "@/utils/schedule/compute";
	import { loadScheduleData } from "@/utils/schedule/data";
	import type { ScheduleData } from "@/utils/schedule/types";
	import ScheduleFullView from "./ScheduleFullView.svelte";
	import ScheduleHeader from "./ScheduleHeader.svelte";
	import ScheduleTodayView from "./ScheduleTodayView.svelte";
	import ScheduleWeekView from "./ScheduleWeekView.svelte";

	let scheduleData: ScheduleData | null = null;
	let viewMode: "today" | "week" | "full" = "today";
	let currentWeek = 1;
	let currentDay = 1;
	let loading = true;
	let updateInterval: ReturnType<typeof setInterval>;
	let showCompletedCourses = false;
	let weekEmptyOpen = false;
	let fullEmptyOpen = false;
	let currentTimeMinutes = 0;
	let prefersReducedMotion = false;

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
				updateInterval = setInterval(refreshTime, 60000);
			})
			.catch((error) => {
				console.error("Failed to load schedule data:", error);
			})
			.finally(() => {
				loading = false;
			});

		const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
		const sync = () => {
			prefersReducedMotion = mql.matches;
		};
		sync();
		mql.addEventListener("change", sync);
		return () => mql.removeEventListener("change", sync);
	});

	onDestroy(() => {
		if (updateInterval) clearInterval(updateInterval);
	});

	$: todayAll = scheduleData
		? getTodayCoursesWithStatus(
				scheduleData,
				currentWeek,
				currentDay,
				currentTimeMinutes,
			)
		: [];
	$: todayCourses = showCompletedCourses
		? todayAll
		: todayAll.filter((c) => !c.isCompleted);
	$: weekDays = scheduleData
		? getWeekCourses(scheduleData, currentWeek, currentDay, currentTimeMinutes)
		: [];
	$: weekActiveDays = weekDays.filter((d) => d.courses.length > 0);
	$: weekEmptyDays = weekDays.filter((d) => d.courses.length === 0 && d.day <= 5);
	$: fullDays = scheduleData
		? getFullScheduleByDay(scheduleData, currentDay)
		: [];
	$: fullActiveDays = fullDays.filter((d) => d.entries.length > 0);
	$: fullEmptyDays = fullDays.filter((d) => d.entries.length === 0 && d.day <= 5);
</script>

<div class="space-y-5 tea-reveal">
	<ScheduleHeader
		{currentWeek}
		{currentDay}
		{scheduleData}
		bind:viewMode
		bind:showCompletedCourses
		hasCompletedToday={todayAll.some((c) => c.isCompleted)}
		{prefersReducedMotion}
	/>

	{#if loading}
		<div class="tea-card p-12 flex items-center justify-center gap-2 text-sm text-[var(--ink-muted)]">
			<span class="w-4 h-4 rounded-full border-2 border-[var(--accent-vivid)] border-t-transparent animate-spin"></span>
			<span>正在加载课程表数据…</span>
		</div>
	{:else if !scheduleData}
		<div class="tea-card p-12 text-center text-sm text-[var(--ink-muted)]">
			加载课程数据失败，请稍后重试。
		</div>
	{:else}
		{#key viewMode}
			<div class="tea-reveal">
				{#if viewMode === "today"}
					<ScheduleTodayView
						{todayCourses}
						totalTodayCount={todayAll.length}
					/>
				{:else if viewMode === "week"}
					<ScheduleWeekView
						activeDays={weekActiveDays}
						emptyDays={weekEmptyDays}
						bind:emptyOpen={weekEmptyOpen}
					/>
				{:else}
					<ScheduleFullView
						activeDays={fullActiveDays}
						emptyDays={fullEmptyDays}
						bind:emptyOpen={fullEmptyOpen}
					/>
				{/if}
			</div>
		{/key}
	{/if}

	<!-- Footer Note -->
	<div class="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
		<span>你好，这是皮梦的课表，请在我没课的时候找我喵</span>
		<a
			href="/schedule_converter/"
			class="font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 py-1.5 px-2 -mr-2 rounded-lg"
		>
			<span>课表文件转换器</span>
			<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M5 12h14M13 5l7 7-7 7"></path>
			</svg>
		</a>
	</div>
</div>
