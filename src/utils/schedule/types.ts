export interface TimeSlot {
	node: number;
	startTime: string;
	endTime: string;
	timeTable: number;
}

export interface CourseSource {
	id: number;
	courseName: string;
	color: string;
	credit: number;
	note: string;
	tableId: number;
}

export interface ScheduleItem {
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

export interface ScheduleConfig {
	startDate: string;
	maxWeek: number;
	nodes: number;
	showSat: boolean;
	showSun: boolean;
	tableName: string;
	sundayFirst?: boolean;
	[key: string]: unknown;
}

export interface ScheduleData {
	config: ScheduleConfig;
	timeSlots: TimeSlot[];
	sources: CourseSource[];
	schedules: ScheduleItem[];
}

export interface CourseWithStatus {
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

export interface DayGroup {
	day: number;
	dayName: string;
	isToday: boolean;
	courses: CourseWithStatus[];
}

export interface FullDayEntry {
	course: CourseSource;
	schedule: ScheduleItem;
	timeRange: string;
	startStr: string;
	endStr: string;
	startMinutes: number;
	endMinutes: number;
}

export interface FullDayGroup {
	day: number;
	dayName: string;
	isToday: boolean;
	entries: FullDayEntry[];
}

export type ScheduleStatusSummary =
	| {
			type: "current";
			course: CourseSource;
			schedule: ScheduleItem;
			timeLabel: string;
			progress: number;
			totalToday: number;
	  }
	| {
			type: "upcoming";
			course: CourseSource;
			schedule: ScheduleItem;
			timeLabel: string;
			minutesUntil: number;
			totalToday: number;
	  }
	| {
			type: "no-class";
			totalToday: 0;
	  }
	| {
			type: "finished";
			totalToday: number;
	  };

export const DAY_NAMES: readonly string[] = [
	"周一",
	"周二",
	"周三",
	"周四",
	"周五",
	"周六",
	"周日",
];
