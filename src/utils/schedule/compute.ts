import {
	type CourseWithStatus,
	DAY_NAMES,
	type DayGroup,
	type FullDayEntry,
	type FullDayGroup,
	type ScheduleData,
	type ScheduleItem,
	type ScheduleStatusSummary,
	type TimeSlot,
} from "./types";

export function parseCourseName(name: string): {
	mainName: string;
	badges: string[];
} {
	const badges: string[] = [];
	const badgePattern = /[（(]([^）)]+)[）)]/g;
	let match: RegExpExecArray | null = badgePattern.exec(name);
	while (match !== null) {
		badges.push(match[1]);
		match = badgePattern.exec(name);
	}
	const mainName = name.replace(/[（(][^）)]+[）)]/g, "").trim() || name;
	return { mainName, badges };
}

export function cleanCourseName(name: string): string {
	return name.replace(/[（(][^）)]+[）)]/g, "").trim() || name;
}

export function toMinutes(time: string): number {
	const [h, m] = time.split(":").map(Number);
	return h * 60 + m;
}

export function calculateCurrentWeekAndDay(
	scheduleData: ScheduleData,
	now: Date = new Date(),
): {
	currentWeek: number;
	currentDay: number;
	currentTimeMinutes: number;
} {
	const semesterStart = new Date(
		scheduleData.config.startDate.replace(/-/g, "/"),
	);
	const diffTime = now.getTime() - semesterStart.getTime();
	const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

	let currentWeek = Math.floor(diffDays / 7) + 1;
	if (currentWeek < 1) currentWeek = 1;
	if (currentWeek > scheduleData.config.maxWeek) {
		currentWeek = scheduleData.config.maxWeek;
	}
	const currentDay = ((now.getDay() + 6) % 7) + 1;
	const currentTimeMinutes = now.getHours() * 60 + now.getMinutes();

	return { currentWeek, currentDay, currentTimeMinutes };
}

export function getTimeSlot(
	scheduleData: ScheduleData,
	node: number,
): TimeSlot | undefined {
	return scheduleData.timeSlots.find((t) => t.node === node);
}

export function getTimeStrings(
	scheduleData: ScheduleData,
	schedule: ScheduleItem,
): {
	startStr: string;
	endStr: string;
	timeRange: string;
	start: number;
	end: number;
} {
	if (schedule.ownTime && schedule.startTime && schedule.endTime) {
		return {
			startStr: schedule.startTime,
			endStr: schedule.endTime,
			timeRange: `${schedule.startTime}-${schedule.endTime}`,
			start: toMinutes(schedule.startTime),
			end: toMinutes(schedule.endTime),
		};
	}
	const startSlot = getTimeSlot(scheduleData, schedule.startNode);
	const endSlot = getTimeSlot(
		scheduleData,
		schedule.startNode + schedule.step - 1,
	);
	if (!startSlot || !endSlot) {
		return { startStr: "", endStr: "", timeRange: "", start: 0, end: 0 };
	}
	return {
		startStr: startSlot.startTime,
		endStr: endSlot.endTime,
		timeRange: `${startSlot.startTime}-${endSlot.endTime}`,
		start: toMinutes(startSlot.startTime),
		end: toMinutes(endSlot.endTime),
	};
}

export function formatWeekRange(schedule: ScheduleItem): string {
	return schedule.startWeek === schedule.endWeek
		? `第 ${schedule.startWeek} 周`
		: `第 ${schedule.startWeek}-${schedule.endWeek} 周`;
}

function buildDayCourseStatus(
	scheduleData: ScheduleData,
	day: number,
	currentWeek: number,
	currentDay: number,
	currentTimeMinutes: number,
): CourseWithStatus[] {
	const result: CourseWithStatus[] = [];

	scheduleData.schedules.forEach((schedule) => {
		if (schedule.day !== day) return;
		if (currentWeek < schedule.startWeek || currentWeek > schedule.endWeek) {
			return;
		}

		const course = scheduleData.sources.find((c) => c.id === schedule.id);
		if (!course) return;

		const { startStr, endStr, timeRange, start, end } = getTimeStrings(
			scheduleData,
			schedule,
		);
		const isToday = day === currentDay;
		const isCurrent =
			isToday && currentTimeMinutes >= start && currentTimeMinutes < end;
		const isCompleted =
			day < currentDay || (isToday && currentTimeMinutes >= end);
		const progress = isCurrent
			? Math.min(
					100,
					Math.max(
						0,
						Math.round(
							((currentTimeMinutes - start) / Math.max(1, end - start)) * 100,
						),
					),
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

export function getTodayCoursesWithStatus(
	scheduleData: ScheduleData,
	currentWeek: number,
	currentDay: number,
	currentTimeMinutes: number,
): CourseWithStatus[] {
	return buildDayCourseStatus(
		scheduleData,
		currentDay,
		currentWeek,
		currentDay,
		currentTimeMinutes,
	);
}

export function getWeekCourses(
	scheduleData: ScheduleData,
	currentWeek: number,
	currentDay: number,
	currentTimeMinutes: number,
): DayGroup[] {
	const weekDays: DayGroup[] = [];
	for (let day = 1; day <= 7; day++) {
		weekDays.push({
			day,
			dayName: DAY_NAMES[day - 1],
			isToday: day === currentDay,
			courses: buildDayCourseStatus(
				scheduleData,
				day,
				currentWeek,
				currentDay,
				currentTimeMinutes,
			),
		});
	}
	return weekDays;
}

export function getFullScheduleByDay(
	scheduleData: ScheduleData,
	currentDay: number,
): FullDayGroup[] {
	const groups: FullDayGroup[] = [];
	for (let day = 1; day <= 7; day++) {
		const entries: FullDayEntry[] = [];
		scheduleData.schedules.forEach((schedule) => {
			if (schedule.day !== day) return;
			const course = scheduleData.sources.find((s) => s.id === schedule.id);
			if (!course) return;
			const { startStr, endStr, timeRange, start, end } = getTimeStrings(
				scheduleData,
				schedule,
			);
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

export function getCurrentScheduleStatus(
	scheduleData: ScheduleData,
	currentWeek: number,
	currentDay: number,
	currentTimeMinutes: number,
): ScheduleStatusSummary {
	const courses = getTodayCoursesWithStatus(
		scheduleData,
		currentWeek,
		currentDay,
		currentTimeMinutes,
	);

	const active = courses.find((c) => c.isCurrent);
	if (active) {
		return {
			type: "current",
			course: active.course,
			schedule: active.schedule,
			timeLabel: active.timeRange,
			progress: active.progress,
			totalToday: courses.length,
		};
	}

	const upcoming = courses.find((c) => !c.isCompleted && !c.isCurrent);
	if (upcoming) {
		return {
			type: "upcoming",
			course: upcoming.course,
			schedule: upcoming.schedule,
			timeLabel: upcoming.timeRange,
			minutesUntil: upcoming.startMinutes - currentTimeMinutes,
			totalToday: courses.length,
		};
	}

	if (courses.length === 0) {
		return { type: "no-class", totalToday: 0 };
	}

	return { type: "finished", totalToday: courses.length };
}
