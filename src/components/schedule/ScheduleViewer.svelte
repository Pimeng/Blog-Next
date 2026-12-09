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

	interface CourseWithStatus {
		course: CourseSource;
		schedule: ScheduleItem;
		timeRange: string;
		startStr: string;
		endStr: string;
		isCurrent: boolean;
		progress: number;
		isCompleted: boolean;
		startMinutes: number;
		endMinutes: number;
	}

	interface DayGroup {
		day: number;
		dayName: string;
		isToday: boolean;
		courses: CourseWithStatus[];
	}

	interface FullDayGroup {
		day: number;
		dayName: string;
		isToday: boolean;
		entries: Array<{
			course: CourseSource;
			schedule: ScheduleItem;
			timeRange: string;
			startStr: string;
			endStr: string;
			startMinutes: number;
			endMinutes: number;
		}>;
	}

	const DAY_NAMES = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

	function parseCourseName(name: string): { mainName: string; badges: string[] } {
		const badges: string[] = [];
		const badgePattern = /[（(]([^）)]+)[）)]/g;
		let match: RegExpExecArray | null;
		while ((match = badgePattern.exec(name)) !== null) {
			badges.push(match[1]);
		}
		const mainName = name.replace(/[（(][^）)]+[）)]/g, "").trim() || name;
		return { mainName, badges };
	}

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

	function getTimeStrings(schedule: ScheduleItem): {
		startStr: string;
		endStr: string;
		timeRange: string;
		start: number;
		end: number;
	} {
		if (schedule.ownTime && schedule.startTime && schedule.endTime) {
			const [sh, sm] = schedule.startTime.split(":").map(Number);
			const [eh, em] = schedule.endTime.split(":").map(Number);
			return {
				startStr: schedule.startTime,
				endStr: schedule.endTime,
				timeRange: `${schedule.startTime}-${schedule.endTime}`,
				start: sh * 60 + sm,
				end: eh * 60 + em,
			};
		}
		const startSlot = getTimeSlot(schedule.startNode);
		const endSlot = getTimeSlot(schedule.startNode + schedule.step - 1);
		if (!startSlot || !endSlot) {
			return { startStr: "", endStr: "", timeRange: "", start: 0, end: 0 };
		}
		const [sh, sm] = startSlot.startTime.split(":").map(Number);
		const [eh, em] = endSlot.endTime.split(":").map(Number);
		return {
			startStr: startSlot.startTime,
			endStr: endSlot.endTime,
			timeRange: `${startSlot.startTime}-${endSlot.endTime}`,
			start: sh * 60 + sm,
			end: eh * 60 + em,
		};
	}

	function getTodayCoursesWithStatus(): CourseWithStatus[] {
		if (!scheduleData) return [];
		const result: CourseWithStatus[] = [];

		scheduleData.schedules.forEach((schedule) => {
			if (schedule.day !== currentDay) return;
			if (currentWeek < schedule.startWeek || currentWeek > schedule.endWeek)
				return;

			const course = scheduleData!.sources.find((c) => c.id === schedule.id);
			if (!course) return;

			const { startStr, endStr, timeRange, start, end } = getTimeStrings(schedule);
			const isCurrent = currentTimeMinutes >= start && currentTimeMinutes < end;
			const isCompleted = currentTimeMinutes >= end;
			const progress = isCurrent
				? Math.round(
						((currentTimeMinutes - start) / Math.max(1, end - start)) * 100,
					)
				: isCompleted
					? 100
					: 0;

			result.push({
				course,
				schedule,
				timeRange,
				startStr,
				endStr,
				isCurrent,
				progress,
				isCompleted,
				startMinutes: start,
				endMinutes: end,
			});
		});

		result.sort((a, b) => a.startMinutes - b.startMinutes);
		return result;
	}

	function getWeekCourses(): DayGroup[] {
		if (!scheduleData) return [];
		const weekDays: DayGroup[] = [];

		for (let day = 1; day <= 7; day++) {
			const dayCourses: CourseWithStatus[] = [];
			scheduleData.schedules.forEach((schedule) => {
				if (schedule.day !== day) return;
				if (currentWeek < schedule.startWeek || currentWeek > schedule.endWeek)
					return;

				const course = scheduleData!.sources.find((c) => c.id === schedule.id);
				if (!course) return;

				const { startStr, endStr, timeRange, start, end } =
					getTimeStrings(schedule);
				const isToday = day === currentDay;
				const isCurrent =
					isToday && currentTimeMinutes >= start && currentTimeMinutes < end;
				const isCompleted = isToday && currentTimeMinutes >= end;
				const progress = isCurrent
					? Math.round(
							((currentTimeMinutes - start) / Math.max(1, end - start)) * 100,
						)
					: isCompleted
						? 100
						: 0;

				dayCourses.push({
					course,
					schedule,
					timeRange,
					startStr,
					endStr,
					isCurrent,
					progress,
					isCompleted,
					startMinutes: start,
					endMinutes: end,
				});
			});

			dayCourses.sort((a, b) => a.startMinutes - b.startMinutes);
			weekDays.push({
				day,
				dayName: DAY_NAMES[day - 1],
				isToday: day === currentDay,
				courses: dayCourses,
			});
		}

		return weekDays;
	}

	function formatWeekRange(schedule: ScheduleItem): string {
		return schedule.startWeek === schedule.endWeek
			? `第 ${schedule.startWeek} 周`
			: `第 ${schedule.startWeek}-${schedule.endWeek} 周`;
	}

	function getFullScheduleByDay(): FullDayGroup[] {
		if (!scheduleData) return [];
		const groups: FullDayGroup[] = [];

		for (let day = 1; day <= 7; day++) {
			const entries: FullDayGroup["entries"] = [];
			scheduleData.schedules.forEach((schedule) => {
				if (schedule.day !== day) return;
				const course = scheduleData!.sources.find((s) => s.id === schedule.id);
				if (!course) return;
				const { startStr, endStr, timeRange, start, end } =
					getTimeStrings(schedule);
				entries.push({
					course,
					schedule,
					timeRange,
					startStr,
					endStr,
					startMinutes: start,
					endMinutes: end,
				});
			});

			entries.sort(
				(a, b) =>
					a.startMinutes - b.startMinutes ||
					a.schedule.startWeek - b.schedule.startWeek,
			);

			groups.push({
				day,
				dayName: DAY_NAMES[day - 1],
				isToday: day === currentDay,
				entries,
			});
		}

		return groups;
	}

	async function loadScheduleData() {
		const cached = (window as any).__teaScheduleCache as
			| ScheduleData
			| undefined;
		if (cached) {
			scheduleData = cached;
			calculateCurrentWeekAndDay();
			updateInterval = setInterval(calculateCurrentWeekAndDay, 60000);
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
			updateInterval = setInterval(calculateCurrentWeekAndDay, 60000);
		} catch (error) {
			console.error("Failed to load schedule data:", error);
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		loadScheduleData();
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

	$: todayAll =
		scheduleData && (currentTimeMinutes, currentWeek, currentDay, true)
			? getTodayCoursesWithStatus()
			: [];
	$: todayCourses = showCompletedCourses
		? todayAll
		: todayAll.filter((c) => !c.isCompleted);
	$: weekDays =
		scheduleData && (currentTimeMinutes, currentWeek, currentDay, true)
			? getWeekCourses()
			: [];
	$: weekActiveDays = weekDays.filter((d) => d.courses.length > 0);
	$: weekEmptyDays = weekDays.filter((d) => d.courses.length === 0);
	$: fullDays = scheduleData ? getFullScheduleByDay() : [];
	$: fullActiveDays = fullDays.filter((d) => d.entries.length > 0);
	$: fullEmptyDays = fullDays.filter((d) => d.entries.length === 0);
</script>

<div class="space-y-5 tea-reveal">
	<!-- Header Card -->
	<section class="tea-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
		<div class="flex flex-wrap items-center gap-2">
			{#if viewMode === "today" && todayAll.some((c) => c.isCompleted)}
				<button
					type="button"
					on:click={() => (showCompletedCourses = !showCompletedCourses)}
					class="h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer"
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

			<div class="relative grid grid-cols-3 bg-[var(--bg-subtle)] border border-[var(--border)] rounded-xl p-1">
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
					class="relative z-10 px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
					class:text-[var(--accent)]={viewMode === "today"}
					class:text-[var(--ink-secondary)]={viewMode !== "today"}
				>
					今日
				</button>
				<button
					type="button"
					on:click={() => (viewMode = "week")}
					aria-pressed={viewMode === "week"}
					class="relative z-10 px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
					class:text-[var(--accent)]={viewMode === "week"}
					class:text-[var(--ink-secondary)]={viewMode !== "week"}
				>
					本周
				</button>
				<button
					type="button"
					on:click={() => (viewMode = "full")}
					aria-pressed={viewMode === "full"}
					class="relative z-10 px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
					class:text-[var(--accent)]={viewMode === "full"}
					class:text-[var(--ink-secondary)]={viewMode !== "full"}
				>
					完整课表
				</button>
			</div>
		</div>
	</section>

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
		{#if todayCourses.length === 0}
			<div class="tea-card p-12 text-center space-y-2">
				<div class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[var(--sage-soft)] text-[var(--sage)] mx-auto mb-1">
					<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M5 13l4 4L19 7" />
					</svg>
				</div>
				<p class="text-lg font-bold text-[var(--ink)]">
					{todayAll.length === 0 ? "皮梦今天没课哦" : "皮梦今天的课上完了哦"}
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
	{:else if viewMode === "week"}
		<div class="space-y-3">
			{#each weekActiveDays as { dayName, isToday, courses }}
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

			<!-- Smooth Animated Collapsible Empty Days -->
			{#if weekEmptyDays.length > 0}
				<div class="tea-card bg-[var(--bg-subtle)]/40 overflow-hidden">
					<button
						type="button"
						on:click={() => (weekEmptyOpen = !weekEmptyOpen)}
						aria-expanded={weekEmptyOpen}
						class="w-full px-4 py-3 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer select-none flex items-center justify-between gap-2"
					>
						<span class="inline-flex items-center gap-2">
							<span class="w-1.5 h-1.5 rounded-full bg-[var(--sage-vivid)]"></span>
							<span>
								本周无课日：<strong class="text-[var(--ink-secondary)] font-medium">{weekEmptyDays.map((d) => d.dayName).join(" · ")}</strong>
							</span>
						</span>
						<span class="inline-flex items-center gap-1 text-[0.7rem] text-[var(--ink-faint)] shrink-0">
							<span>{weekEmptyOpen ? "收起" : `展开 (${weekEmptyDays.length} 天)`}</span>
							<svg
								class="w-3.5 h-3.5 transition-transform duration-250"
								class:rotate-180={weekEmptyOpen}
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
							>
								<path d="M6 9l6 6 6-6" />
							</svg>
						</span>
					</button>
					<div class="tea-accordion-body" data-open={weekEmptyOpen}>
						<div class="tea-accordion-inner">
							<div class="px-4 pb-3 pt-2.5 border-t border-[var(--border)] flex flex-wrap gap-2">
								{#each weekEmptyDays as { dayName, isToday }}
									<span class="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--sage-border)] text-xs text-[var(--sage)]">
										{dayName}{isToday ? "（今天）" : ""} · 无课程
									</span>
								{/each}
							</div>
						</div>
					</div>
				</div>
			{/if}
		</div>
	{:else}
		<!-- Full Semester Timetable Grouped Naturally by Weekday -->
		<div class="space-y-3">
			{#each fullActiveDays as { dayName, isToday, entries }}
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

			{#if fullEmptyDays.length > 0}
				<div class="tea-card bg-[var(--bg-subtle)]/40 overflow-hidden">
					<button
						type="button"
						on:click={() => (fullEmptyOpen = !fullEmptyOpen)}
						aria-expanded={fullEmptyOpen}
						class="w-full px-4 py-3 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer select-none flex items-center justify-between gap-2"
					>
						<span class="inline-flex items-center gap-2">
							<span class="w-1.5 h-1.5 rounded-full bg-[var(--sage-vivid)]"></span>
							<span>
								全学期无课日：<strong class="text-[var(--ink-secondary)] font-medium">{fullEmptyDays.map((d) => d.dayName).join(" · ")}</strong>
							</span>
						</span>
						<span class="inline-flex items-center gap-1 text-[0.7rem] text-[var(--ink-faint)] shrink-0">
							<span>{fullEmptyOpen ? "收起" : `展开 (${fullEmptyDays.length} 天)`}</span>
							<svg
								class="w-3.5 h-3.5 transition-transform duration-250"
								class:rotate-180={fullEmptyOpen}
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
							>
								<path d="M6 9l6 6 6-6" />
							</svg>
						</span>
					</button>
					<div class="tea-accordion-body" data-open={fullEmptyOpen}>
						<div class="tea-accordion-inner">
							<div class="px-4 pb-3 pt-2.5 border-t border-[var(--border)] flex flex-wrap gap-2">
								{#each fullEmptyDays as { dayName }}
									<span class="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--sage-border)] text-xs text-[var(--sage)]">
										{dayName} · 无课程
									</span>
								{/each}
							</div>
						</div>
					</div>
				</div>
			{/if}
		</div>
		{/if}
		</div>
		{/key}
	{/if}

	<!-- Footer Note -->
	<div class="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
		<span>你好，这是皮梦的课表，请在我没课的时候找我喵</span>
		<a
			href="/schedule_converter/"
			class="font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1"
		>
			<span>课表文件转换器</span>
			<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M5 12h14M13 5l7 7-7 7"></path>
			</svg>
		</a>
	</div>
</div>
