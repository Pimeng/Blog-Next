import type {
	CourseSource,
	ScheduleConfig,
	ScheduleData,
	ScheduleItem,
	TimeSlot,
} from "./types";

interface ScheduleCacheWindow extends Window {
	__teaScheduleCache?: ScheduleData;
	__teaSchedulePromise?: Promise<ScheduleData>;
}

export async function loadScheduleData(): Promise<ScheduleData> {
	const win = window as ScheduleCacheWindow;
	if (win.__teaScheduleCache) {
		return win.__teaScheduleCache;
	}
	if (win.__teaSchedulePromise) {
		return win.__teaSchedulePromise;
	}

	const promise = (async () => {
		const [configRes, timeRes, sourcesRes, mainRes] = await Promise.all([
			fetch("/schedule/schedule_config.json"),
			fetch("/schedule/schedule_time.json"),
			fetch("/schedule/schedule_sources.json"),
			fetch("/schedule/schedule_main.json"),
		]);

		const [config, timeSlots, sources, schedules] = (await Promise.all([
			configRes.json(),
			timeRes.json(),
			sourcesRes.json(),
			mainRes.json(),
		])) as [ScheduleConfig, TimeSlot[], CourseSource[], ScheduleItem[]];

		const data: ScheduleData = { config, timeSlots, sources, schedules };
		win.__teaScheduleCache = data;
		return data;
	})();

	win.__teaSchedulePromise = promise;
	try {
		return await promise;
	} finally {
		if (win.__teaSchedulePromise === promise) {
			delete win.__teaSchedulePromise;
		}
	}
}
