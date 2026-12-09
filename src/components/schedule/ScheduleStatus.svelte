<script lang="ts">
	import { onDestroy, onMount } from "svelte";

	interface TimeSlot {
		node: number;
		startTime: string;
		endTime: string;
		timeTable: number;
	}

	interface CourseSource {
		id: number;
		courseName: string;
		color: string;
		credit: number;
		note: string;
		tableId: number;
	}

	interface ScheduleItem {
		id: number;
		day: number;
		startWeek: number;
		endWeek: number;
		startNode: number;
		step: number;
		room: string;
		teacher: string;
		type: number;
		tableId: number;
		level: number;
		ownTime: boolean;
		startTime: string;
		endTime: string;
	}

	interface ScheduleConfig {
		startDate: string;
		maxWeek: number;
		nodes: number;
		showSat: boolean;
		showSun: boolean;
		tableName: string;
	}

	interface ScheduleData {
		config: ScheduleConfig;
		timeSlots: TimeSlot[];
		sources: CourseSource[];
		schedules: ScheduleItem[];
	}

	const DAY_NAMES = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

	let scheduleData: ScheduleData | null = null;
	let loading = true;
	let currentWeek = 1;
	let currentDay = 1;
	let currentTimeMinutes = 0;
	let timer: ReturnType<typeof setInterval> | null = null;

	function cleanCourseName(name: string): string {
		return name.replace(/[（(][^）)]+[）)]/g, "").trim() || name;
	}

	function calculateCurrentWeekAndDay() {
		if (!scheduleData) return;
		const now = new Date();
		const semesterStart = new Date(
			scheduleData.config.startDate.replace(/-/g, "/"),
		);
		const diffTime = now.getTime() - semesterStart.getTime();
		const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

		currentWeek = Math.floor(diffDays / 7) + 1;
		if (currentWeek < 1) currentWeek = 1;
		if (currentWeek > scheduleData.config.maxWeek) {
			currentWeek = scheduleData.config.maxWeek;
		}

		currentDay = ((now.getDay() + 6) % 7) + 1;
		currentTimeMinutes = now.getHours() * 60 + now.getMinutes();
	}

	function getTimeSlot(node: number): TimeSlot | undefined {
		return scheduleData?.timeSlots.find((t) => t.node === node);
	}

	function getCourseTimeRange(schedule: ScheduleItem): {
		start: number;
		end: number;
		label: string;
	} {
		if (schedule.ownTime && schedule.startTime && schedule.endTime) {
			const [sh, sm] = schedule.startTime.split(":").map(Number);
			const [eh, em] = schedule.endTime.split(":").map(Number);
			return {
				start: sh * 60 + sm,
				end: eh * 60 + em,
				label: `${schedule.startTime}-${schedule.endTime}`,
			};
		}

		const startSlot = getTimeSlot(schedule.startNode);
		const endSlot = getTimeSlot(schedule.startNode + schedule.step - 1);
		if (!startSlot || !endSlot) return { start: 0, end: 0, label: "" };

		const [sh, sm] = startSlot.startTime.split(":").map(Number);
		const [eh, em] = endSlot.endTime.split(":").map(Number);
		return {
			start: sh * 60 + sm,
			end: eh * 60 + em,
			label: `${startSlot.startTime}-${endSlot.endTime}`,
		};
	}

	function getCurrentStatus() {
		if (!scheduleData) return { type: "no-class" as const, totalToday: 0 };

		const courses: Array<{
			course: CourseSource;
			schedule: ScheduleItem;
			isCurrent: boolean;
			isCompleted: boolean;
			startMinutes: number;
			endMinutes: number;
			timeLabel: string;
		}> = [];

		scheduleData.schedules.forEach((schedule) => {
			if (schedule.day !== currentDay) return;
			if (currentWeek < schedule.startWeek || currentWeek > schedule.endWeek)
				return;

			const course = scheduleData!.sources.find((c) => c.id === schedule.id);
			if (!course) return;

			const { start, end, label } = getCourseTimeRange(schedule);
			courses.push({
				course,
				schedule,
				isCurrent: currentTimeMinutes >= start && currentTimeMinutes < end,
				isCompleted: currentTimeMinutes >= end,
				startMinutes: start,
				endMinutes: end,
				timeLabel: label,
			});
		});

		courses.sort((a, b) => a.startMinutes - b.startMinutes);

		const active = courses.find((c) => c.isCurrent);
		if (active) {
			const progress = Math.min(
				100,
				Math.max(
					0,
					Math.round(
						((currentTimeMinutes - active.startMinutes) /
							Math.max(1, active.endMinutes - active.startMinutes)) *
							100,
					),
				),
			);
			return {
				type: "current" as const,
				course: active.course,
				schedule: active.schedule,
				timeLabel: active.timeLabel,
				progress,
				totalToday: courses.length,
			};
		}

		const upcoming = courses.find((c) => !c.isCompleted && !c.isCurrent);
		if (upcoming) {
			return {
				type: "upcoming" as const,
				course: upcoming.course,
				schedule: upcoming.schedule,
				timeLabel: upcoming.timeLabel,
				minutesUntil: upcoming.startMinutes - currentTimeMinutes,
				totalToday: courses.length,
			};
		}

		if (courses.length === 0) {
			return { type: "no-class" as const, totalToday: 0 };
		}

		return { type: "finished" as const, totalToday: courses.length };
	}

	async function loadScheduleData() {
		const cached = (window as any).__teaScheduleCache as
			| ScheduleData
			| undefined;
		if (cached) {
			scheduleData = cached;
			calculateCurrentWeekAndDay();
			loading = false;
			return;
		}

		try {
			const [configRes, timeRes, sourcesRes, mainRes] = await Promise.all([
				fetch("/schedule/schedule_config.json"),
				fetch("/schedule/schedule_time.json"),
				fetch("/schedule/schedule_sources.json"),
				fetch("/schedule/schedule_main.json"),
			]);

			const [config, timeSlots, sources, schedules] = await Promise.all([
				configRes.json(),
				timeRes.json(),
				sourcesRes.json(),
				mainRes.json(),
			]);

			scheduleData = { config, timeSlots, sources, schedules };
			(window as any).__teaScheduleCache = scheduleData;
			calculateCurrentWeekAndDay();
		} catch (error) {
			console.error("Failed to load schedule data:", error);
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		loadScheduleData();
		timer = setInterval(calculateCurrentWeekAndDay, 60000);
	});

	onDestroy(() => {
		if (timer) clearInterval(timer);
	});

	$: status = scheduleData
		? (currentTimeMinutes, currentWeek, currentDay, getCurrentStatus())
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
				课表 · 第{currentWeek}周 {DAY_NAMES[currentDay - 1]}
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
	{:else if status?.type === "current"}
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
	{:else if status?.type === "upcoming"}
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
	{:else if status?.type === "no-class"}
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
				今天共 {status?.totalToday ?? 0} 节课已上完，现在有空喵~
			</p>
		</div>
	{/if}
</a>
