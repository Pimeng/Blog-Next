import JSZip from "jszip";
import { toMinutes } from "./compute";
import type {
	CourseSource,
	ScheduleConfig,
	ScheduleItem,
	TimeSlot,
} from "./types";

export interface ShiGuangCourse {
	name: string;
	teacher?: string;
	position?: string;
	day: number;
	startSection?: number | null;
	endSection?: number | null;
	weeks?: number[];
	isCustomTime?: boolean;
	customStartTime?: string | null;
	customEndTime?: string | null;
	color?: number | null;
	remark?: string | null;
	credit?: number | null;
}

export interface ShiGuangTimeSlot {
	number: number;
	startTime: string;
	endTime: string;
	alias?: string | null;
}

export interface ShiGuangConfig {
	semesterStartDate?: string | null;
	semesterTotalWeeks?: number;
	defaultClassDuration?: number;
	defaultBreakDuration?: number;
	firstDayOfWeek?: number;
}

export interface ShiGuangExport {
	courses: ShiGuangCourse[];
	timeSlots?: ShiGuangTimeSlot[] | null;
	config?: ShiGuangConfig | null;
}

export interface ParsedSchedule {
	timeSlots: TimeSlot[];
	tableConfig: ScheduleConfig;
	courses: CourseSource[];
	scheduleItems: ScheduleItem[];
}

const SHIGUANG_COLORS = [
	"ffcc99",
	"ffe699",
	"e6ff99",
	"ccff99",
	"99ffb3",
	"99ffe6",
	"99ffff",
	"99e6ff",
	"b399ff",
	"ff99e6",
	"ff99cc",
	"ff99b3",
];

function shiGuangColor(
	index: number | null | undefined,
	fallbackIndex: number,
): string {
	const i = typeof index === "number" && index >= 0 ? index : fallbackIndex;
	return `#ff${SHIGUANG_COLORS[i % SHIGUANG_COLORS.length]}`;
}

export function isShiGuangExport(value: unknown): value is ShiGuangExport {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return false;
	}
	const record = value as Record<string, unknown>;
	return (
		Array.isArray(record.courses) &&
		("timeSlots" in record || "config" in record)
	);
}

function toWeekRanges(weeks: number[]): [number, number][] {
	const sorted = [
		...new Set(weeks.filter((w) => Number.isInteger(w) && w > 0)),
	].sort((a, b) => a - b);
	const ranges: [number, number][] = [];
	for (const week of sorted) {
		const last = ranges[ranges.length - 1];
		if (last && week === last[1] + 1) {
			last[1] = week;
		} else {
			ranges.push([week, week]);
		}
	}
	return ranges;
}

function inferNodes(
	start: string,
	end: string,
	slots: TimeSlot[],
): { startNode: number; step: number } {
	if (slots.length === 0) return { startNode: 1, step: 1 };
	const s = toMinutes(start);
	const e = toMinutes(end);
	const overlapped = slots.filter(
		(slot) => toMinutes(slot.startTime) < e && toMinutes(slot.endTime) > s,
	);
	if (overlapped.length > 0) {
		return { startNode: overlapped[0].node, step: overlapped.length };
	}
	const next = slots.find((slot) => toMinutes(slot.startTime) >= e);
	return {
		startNode: next ? next.node : slots[slots.length - 1].node,
		step: 1,
	};
}

function normalizeDate(date: string): string {
	const match = date.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
	if (!match) {
		throw new Error(`学期开始日期格式不正确：${date}`);
	}
	return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
}

export function convertShiGuang(
	data: ShiGuangExport,
	tableName: string,
): ParsedSchedule {
	const config = data.config ?? {};
	if (!config.semesterStartDate) {
		throw new Error(
			"导出文件中没有学期开始日期，请先在时光课程表中设置后重新导出",
		);
	}

	const timeSlots: TimeSlot[] = (data.timeSlots ?? [])
		.slice()
		.sort((a, b) => a.number - b.number)
		.map((slot) => ({
			endTime: slot.endTime,
			node: slot.number,
			startTime: slot.startTime,
			timeTable: 1,
		}));

	const courses: CourseSource[] = [];
	const courseIdByName = new Map<string, number>();
	const scheduleItems: ScheduleItem[] = [];

	for (const item of data.courses) {
		const name = (item.name ?? "").trim();
		if (!name || !(item.day >= 1 && item.day <= 7)) continue;

		let startNode: number;
		let step: number;
		let ownTime = false;
		let startTime = "";
		let endTime = "";

		if (item.isCustomTime && item.customStartTime && item.customEndTime) {
			ownTime = true;
			startTime = item.customStartTime;
			endTime = item.customEndTime;
			({ startNode, step } = inferNodes(startTime, endTime, timeSlots));
		} else if (typeof item.startSection === "number") {
			startNode = item.startSection;
			const endSection =
				typeof item.endSection === "number"
					? item.endSection
					: item.startSection;
			step = Math.max(1, endSection - item.startSection + 1);
		} else {
			continue;
		}

		let id = courseIdByName.get(name);
		if (id === undefined) {
			id = courses.length;
			courseIdByName.set(name, id);
			courses.push({
				color: shiGuangColor(item.color, id),
				courseName: name,
				credit: item.credit ?? 0,
				id,
				note: item.remark ?? "",
				tableId: 1,
			});
		} else if (!courses[id].note && item.remark) {
			courses[id].note = item.remark;
		}

		for (const [startWeek, endWeek] of toWeekRanges(item.weeks ?? [])) {
			scheduleItems.push({
				day: item.day,
				endTime,
				endWeek,
				id,
				level: 0,
				ownTime,
				room: item.position ?? "",
				startNode,
				startTime,
				startWeek,
				step,
				tableId: 1,
				teacher: item.teacher ?? "",
				type: 0,
			});
		}
	}

	const maxWeekInCourses = scheduleItems.reduce(
		(max, s) => Math.max(max, s.endWeek),
		0,
	);
	const maxNodeInCourses = scheduleItems.reduce(
		(max, s) => Math.max(max, s.startNode + s.step - 1),
		0,
	);

	const tableConfig: ScheduleConfig = {
		id: 1,
		maxWeek: Math.max(config.semesterTotalWeeks ?? 0, maxWeekInCourses, 1),
		nodes: Math.max(timeSlots.length, maxNodeInCourses),
		showSat: scheduleItems.some((s) => s.day === 6),
		showSun: scheduleItems.some((s) => s.day === 7),
		startDate: normalizeDate(config.semesterStartDate),
		sundayFirst: config.firstDayOfWeek === 7,
		tableName: tableName || "时光课程表",
		timeTable: 1,
		source: "shiguangschedule",
		updateTime: Date.now(),
	};

	return { timeSlots, tableConfig, courses, scheduleItems };
}

function extractScheduleContent(rawData: string): string {
	let current: unknown = rawData.trim();
	for (let depth = 0; depth < 5; depth += 1) {
		if (typeof current === "string") {
			const currentStr = current;
			try {
				const parsed: unknown = JSON.parse(currentStr);
				if (
					typeof parsed === "string" ||
					(parsed && typeof parsed === "object")
				) {
					current = parsed;
					continue;
				}
			} catch {
				return currentStr;
			}
		}
		if (current && typeof current === "object") {
			const record = current as Record<string, unknown>;
			if (typeof record.shareData === "string") {
				current = record.shareData;
				continue;
			}
			if (record.data !== undefined) {
				current = record.data;
				continue;
			}
		}
		break;
	}
	if (typeof current !== "string") {
		throw new Error("未找到课表数据，请检查 JSON 是否为 WakeUp 分享数据");
	}
	return current;
}

function parseWakeUpData(rawData: string): ParsedSchedule {
	const dataContent = extractScheduleContent(rawData);
	const lines = dataContent.trim().split(/\r?\n/);
	if (lines.length < 5) {
		throw new Error(
			"数据格式不正确：既不是时光课程表导出文件，也不是 WakeUp 分享数据",
		);
	}
	return {
		timeSlots: JSON.parse(lines[1]) as TimeSlot[],
		tableConfig: JSON.parse(lines[2]) as ScheduleConfig,
		courses: JSON.parse(lines[3]) as CourseSource[],
		scheduleItems: JSON.parse(lines[4]) as ScheduleItem[],
	};
}

export function parseScheduleData(
	rawData: string,
	tableName: string,
): ParsedSchedule {
	let json: unknown;
	try {
		json = JSON.parse(rawData);
	} catch {
		json = undefined;
	}
	if (isShiGuangExport(json)) {
		return convertShiGuang(json, tableName);
	}
	const parsed = parseWakeUpData(rawData);
	if (tableName) parsed.tableConfig.tableName = tableName;
	return parsed;
}

export async function createScheduleZip(data: ParsedSchedule): Promise<Blob> {
	const zip = new JSZip();
	const folder = zip.folder("schedule");
	if (!folder) throw new Error("Failed to create folder");
	folder.file(
		"schedule_config.json",
		JSON.stringify(data.tableConfig, null, 2),
	);
	folder.file("schedule_time.json", JSON.stringify(data.timeSlots, null, 2));
	folder.file(
		"schedule_sources.json",
		JSON.stringify(data.courses, null, 2),
	);
	folder.file(
		"schedule_main.json",
		JSON.stringify(data.scheduleItems, null, 2),
	);
	return zip.generateAsync({ type: "blob" });
}
