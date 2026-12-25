export type PerformanceMode = "auto" | "smooth" | "balanced" | "full";
export type PerformanceTier = Exclude<PerformanceMode, "auto">;
export type PreloadMode = "smart" | "hover" | "off";
export type FeedColumns = "auto" | "1" | "2" | "3";
export type ReadingFontSize = "small" | "medium" | "large" | "xlarge";
export type ReadingLineHeight = "compact" | "standard" | "loose";

export interface SitePreferences {
	performanceMode: PerformanceMode;
	glassEffect: boolean;
	reduceMotion: boolean;
	preloadMode: PreloadMode;
	autoPlayMusic: boolean;
	musicDynamicBackground: boolean;
	feedColumns: FeedColumns;
	cardCovers: boolean;
	cardExcerpts: boolean;
	cardTags: boolean;
	readingFontSize: ReadingFontSize;
	readingLineHeight: ReadingLineHeight;
	focusReading: boolean;
}

export interface HardwareProfile {
	cpuPerformance: number | null;
	cores: number | null;
	memoryGb: number | null;
	saveData: boolean;
	effectiveType: string | null;
	reducedMotion: boolean;
	autoTier: PerformanceTier;
	reason: string;
}

export const SITE_PREFERENCES_STORAGE_KEY = "tea_site_preferences_v1";
export const SITE_PREFERENCES_EVENT = "tea:preferences-change";

export const DEFAULT_SITE_PREFERENCES: SitePreferences = {
	performanceMode: "auto",
	glassEffect: true,
	reduceMotion: false,
	preloadMode: "smart",
	autoPlayMusic: false,
	musicDynamicBackground: true,
	feedColumns: "auto",
	cardCovers: true,
	cardExcerpts: true,
	cardTags: true,
	readingFontSize: "medium",
	readingLineHeight: "standard",
	focusReading: false,
};

type NavigatorWithHints = Navigator & {
	cpuPerformance?: number;
	deviceMemory?: number;
	connection?: {
		saveData?: boolean;
		effectiveType?: string;
		addEventListener?: (type: string, listener: () => void) => void;
		removeEventListener?: (type: string, listener: () => void) => void;
	};
};

function isPerformanceMode(value: unknown): value is PerformanceMode {
	return (
		value === "auto" ||
		value === "smooth" ||
		value === "balanced" ||
		value === "full"
	);
}

function isPreloadMode(value: unknown): value is PreloadMode {
	return value === "smart" || value === "hover" || value === "off";
}

function isFeedColumns(value: unknown): value is FeedColumns {
	return value === "auto" || value === "1" || value === "2" || value === "3";
}

function isReadingFontSize(value: unknown): value is ReadingFontSize {
	return (
		value === "small" ||
		value === "medium" ||
		value === "large" ||
		value === "xlarge"
	);
}

function isReadingLineHeight(value: unknown): value is ReadingLineHeight {
	return value === "compact" || value === "standard" || value === "loose";
}

function computeAutoTier(
	cpuPerformance: number | null,
	cores: number | null,
	memoryGb: number | null,
	saveData: boolean,
	effectiveType: string | null,
	reducedMotion: boolean,
): { tier: PerformanceTier; reason: string } {
	if (reducedMotion) {
		return { tier: "smooth", reason: "系统已开启减少动态效果" };
	}
	if (saveData || effectiveType === "slow-2g" || effectiveType === "2g") {
		return { tier: "smooth", reason: "当前网络开启省流模式或速率较低" };
	}

	let score = 2;
	const hasCpuTier = cpuPerformance !== null && cpuPerformance > 0;
	if (hasCpuTier) {
		if (cpuPerformance <= 1) score -= 2;
		else if (cpuPerformance === 2) score -= 1;
		else if (cpuPerformance >= 4) score += 1;
	} else if (cores !== null) {
		if (cores <= 2) score -= 2;
		else if (cores <= 4) score -= 1;
		else if (cores >= 8) score += 1;
	}
	if (memoryGb !== null) {
		if (memoryGb <= 2) score -= 2;
		else if (memoryGb <= 4) score -= 1;
		else if (memoryGb >= 8) score += 1;
	}

	const source = hasCpuTier
		? `CPU Performance API 档位 ${cpuPerformance}`
		: "CPU 线程数与内存近似值";
	if (score <= 0)
		return { tier: "smooth", reason: `${source}，提示性能余量较低` };
	if (score <= 2)
		return { tier: "balanced", reason: `${source}，适合均衡配置` };
	return { tier: "full", reason: `${source}，可启用完整效果` };
}

interface PreferenceState {
	current?: SitePreferences;
}

interface PreferencesWindow extends Window {
	__teaSitePrefsInitialized?: boolean;
	__teaSitePrefs?: PreferenceState;
	__teaTakeInitialPrefs?: () => Partial<SitePreferences>;
}

function normalizeSitePreferences(
	parsed: Partial<SitePreferences>,
): SitePreferences {
	return {
		performanceMode: isPerformanceMode(parsed.performanceMode)
			? parsed.performanceMode
			: DEFAULT_SITE_PREFERENCES.performanceMode,
		glassEffect:
			typeof parsed.glassEffect === "boolean"
				? parsed.glassEffect
				: DEFAULT_SITE_PREFERENCES.glassEffect,
		reduceMotion:
			typeof parsed.reduceMotion === "boolean"
				? parsed.reduceMotion
				: DEFAULT_SITE_PREFERENCES.reduceMotion,
		preloadMode: isPreloadMode(parsed.preloadMode)
			? parsed.preloadMode
			: DEFAULT_SITE_PREFERENCES.preloadMode,
		autoPlayMusic:
			typeof parsed.autoPlayMusic === "boolean"
				? parsed.autoPlayMusic
				: DEFAULT_SITE_PREFERENCES.autoPlayMusic,
		musicDynamicBackground:
			typeof parsed.musicDynamicBackground === "boolean"
				? parsed.musicDynamicBackground
				: DEFAULT_SITE_PREFERENCES.musicDynamicBackground,
		feedColumns: isFeedColumns(parsed.feedColumns)
			? parsed.feedColumns
			: DEFAULT_SITE_PREFERENCES.feedColumns,
		cardCovers:
			typeof parsed.cardCovers === "boolean"
				? parsed.cardCovers
				: DEFAULT_SITE_PREFERENCES.cardCovers,
		cardExcerpts:
			typeof parsed.cardExcerpts === "boolean"
				? parsed.cardExcerpts
				: DEFAULT_SITE_PREFERENCES.cardExcerpts,
		cardTags:
			typeof parsed.cardTags === "boolean"
				? parsed.cardTags
				: DEFAULT_SITE_PREFERENCES.cardTags,
		readingFontSize: isReadingFontSize(parsed.readingFontSize)
			? parsed.readingFontSize
			: DEFAULT_SITE_PREFERENCES.readingFontSize,
		readingLineHeight: isReadingLineHeight(parsed.readingLineHeight)
			? parsed.readingLineHeight
			: DEFAULT_SITE_PREFERENCES.readingLineHeight,
		focusReading:
			typeof parsed.focusReading === "boolean"
				? parsed.focusReading
				: DEFAULT_SITE_PREFERENCES.focusReading,
	};
}

function parsePreferences(raw: string | null): SitePreferences | undefined {
	if (raw === null) return { ...DEFAULT_SITE_PREFERENCES };
	try {
		const value = JSON.parse(raw);
		if (value && typeof value === "object" && !Array.isArray(value)) {
			return normalizeSitePreferences(value);
		}
	} catch {
		// A corrupt update must not replace a working snapshot.
	}
}

// The layout, settings island and music page can start in any order.
// Hand off storage events on first access, even before DOM initialization.
function preferenceState(win: PreferencesWindow): PreferenceState {
	if (win.__teaSitePrefs) return win.__teaSitePrefs;
	const state: PreferenceState = {};
	const initial = win.__teaTakeInitialPrefs?.();
	if (initial) state.current = normalizeSitePreferences(initial);
	win.__teaSitePrefs = state;

	win.addEventListener("storage", (event) => {
		if (event.key !== SITE_PREFERENCES_STORAGE_KEY && event.key !== null)
			return;
		try {
			if (event.storageArea && event.storageArea !== win.localStorage) return;
		} catch {
			return;
		}
		const snapshot = parsePreferences(
			event.key === null ? null : event.newValue,
		);
		if (!snapshot) return;
		state.current = snapshot;
		if (win.__teaSitePrefsInitialized) applySitePreferences();
	});

	return state;
}

function loadInitialPreferences(win: PreferencesWindow): SitePreferences {
	try {
		const stored = parsePreferences(
			win.localStorage.getItem(SITE_PREFERENCES_STORAGE_KEY),
		);
		if (stored) return stored;
	} catch {
		// Even accessing window.localStorage can throw.
	}
	return { ...DEFAULT_SITE_PREFERENCES };
}

export function readSitePreferences(): SitePreferences {
	if (typeof window === "undefined") return { ...DEFAULT_SITE_PREFERENCES };
	const state = preferenceState(window);
	state.current ??= loadInitialPreferences(window);
	return { ...state.current };
}

export function getHardwareProfile(): HardwareProfile {
	const nav = navigator as NavigatorWithHints;
	const cpuPerformance =
		typeof nav.cpuPerformance === "number" &&
		Number.isInteger(nav.cpuPerformance) &&
		nav.cpuPerformance >= 0 &&
		nav.cpuPerformance <= 32
			? nav.cpuPerformance
			: null;
	const cores =
		typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency > 0
			? nav.hardwareConcurrency
			: null;
	const memoryGb =
		typeof nav.deviceMemory === "number" && nav.deviceMemory > 0
			? nav.deviceMemory
			: null;
	const saveData = Boolean(nav.connection?.saveData);
	const effectiveType = nav.connection?.effectiveType || null;
	const reducedMotion = window.matchMedia(
		"(prefers-reduced-motion: reduce)",
	).matches;
	const { tier, reason } = computeAutoTier(
		cpuPerformance,
		cores,
		memoryGb,
		saveData,
		effectiveType,
		reducedMotion,
	);
	return {
		cpuPerformance,
		cores,
		memoryGb,
		saveData,
		effectiveType,
		reducedMotion,
		autoTier: tier,
		reason,
	};
}

export function resolveEffectiveTier(
	prefs: SitePreferences,
	hardware: HardwareProfile = getHardwareProfile(),
): PerformanceTier {
	return prefs.performanceMode === "auto"
		? hardware.autoTier
		: prefs.performanceMode;
}

interface CardSnapshot {
	card: HTMLElement;
	x: number;
	y: number;
}

const flipAnimations = new WeakMap<HTMLElement, Animation>();

function captureVisibleCards(): CardSnapshot[] {
	if (!document.getElementById("tea-post-stream")) return [];
	const result: CardSnapshot[] = [];
	for (const card of document.querySelectorAll<HTMLElement>(
		"#tea-post-stream [data-post-card]:not(.hidden)",
	)) {
		const rect = card.getBoundingClientRect();
		if (rect.bottom < -120 || rect.top > window.innerHeight + 120) continue;
		result.push({ card, x: rect.left, y: rect.top });
	}
	return result;
}

function animateCardReflow(before: CardSnapshot[]): void {
	const beforeMap = new Map(before.map((item) => [item.card, item]));
	for (const card of beforeMap.keys()) {
		flipAnimations.get(card)?.cancel();
	}
	for (const card of beforeMap.keys()) {
		if (!card.isConnected || card.classList.contains("hidden")) continue;
		const prev = beforeMap.get(card);
		if (!prev) continue;
		const rect = card.getBoundingClientRect();
		const dx = prev.x - rect.left;
		const dy = prev.y - rect.top;
		if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
			const fade = card.animate([{ opacity: 0.86 }, { opacity: 1 }], {
				duration: 180,
				easing: "ease-out",
			});
			flipAnimations.set(card, fade);
			continue;
		}
		const anim = card.animate(
			[
				{ transform: `translate3d(${dx}px, ${dy}px, 0)` },
				{ transform: "translate3d(0, 0, 0)" },
			],
			{
				duration: 300,
				easing: "cubic-bezier(0.22, 1, 0.36, 1)",
			},
		);
		flipAnimations.set(card, anim);
	}
}

export function applySitePreferences(
	prefs: SitePreferences = readSitePreferences(),
	notify = true,
): void {
	if (typeof document === "undefined") return;
	const root = document.documentElement;
	const hardware = getHardwareProfile();
	const tier = resolveEffectiveTier(prefs, hardware);
	const reducedMotion = prefs.reduceMotion || hardware.reducedMotion;
	const animate = notify && !reducedMotion && tier !== "smooth";
	const data = root.dataset;
	const attrs = {
		teaPerf: tier,
		teaBlur: prefs.glassEffect ? "on" : "off",
		teaMotion: reducedMotion ? "reduced" : "full",
		teaPreload: prefs.preloadMode,
		teaMusicBg:
			prefs.musicDynamicBackground && tier !== "smooth" ? "dynamic" : "static",
		teaFeedCols: prefs.feedColumns,
		teaCardCovers: prefs.cardCovers ? "on" : "off",
		teaCardExcerpt: prefs.cardExcerpts ? "on" : "off",
		teaCardTags: prefs.cardTags ? "on" : "off",
		teaFontSize: prefs.readingFontSize,
		teaLineHeight: prefs.readingLineHeight,
		teaFocusReading: prefs.focusReading ? "on" : "off",
	};
	const layoutChanged =
		animate &&
		(data.teaFeedCols !== attrs.teaFeedCols ||
			data.teaCardCovers !== attrs.teaCardCovers ||
			data.teaCardExcerpt !== attrs.teaCardExcerpt ||
			data.teaCardTags !== attrs.teaCardTags ||
			data.teaFocusReading !== attrs.teaFocusReading);
	const typographyChanged =
		animate &&
		(data.teaFontSize !== attrs.teaFontSize ||
			data.teaLineHeight !== attrs.teaLineHeight);
	const cardSnapshots = layoutChanged ? captureVisibleCards() : [];

	for (const name of Object.keys(attrs) as (keyof typeof attrs)[]) {
		if (data[name] !== attrs[name]) data[name] = attrs[name];
	}

	if (cardSnapshots.length > 0) {
		animateCardReflow(cardSnapshots);
	}
	if (typographyChanged) {
		const content = document.querySelector<HTMLElement>(
			".markdown-content, .custom-md",
		);
		content?.animate([{ opacity: 0.84 }, { opacity: 1 }], {
			duration: 200,
			easing: "ease-out",
		});
	}

	if (notify) {
		window.dispatchEvent(
			new CustomEvent(SITE_PREFERENCES_EVENT, {
				detail: { preferences: prefs, hardware, tier },
			}),
		);
	}
}

export function saveSitePreferences(prefs: SitePreferences): void {
	if (typeof window === "undefined") return;
	const snapshot = normalizeSitePreferences(prefs);
	preferenceState(window).current = snapshot;
	try {
		window.localStorage.setItem(
			SITE_PREFERENCES_STORAGE_KEY,
			JSON.stringify(snapshot),
		);
	} catch {
		// Keep the tab's snapshot. The next explicit save will try again.
	}
	applySitePreferences();
}

export function initSitePreferences(): void {
	if (typeof window === "undefined") return;
	const win = window as PreferencesWindow;
	if (win.__teaSitePrefsInitialized) return;
	win.__teaSitePrefsInitialized = true;

	applySitePreferences(readSitePreferences(), false);

	const refresh = () => applySitePreferences();
	const motionMql = window.matchMedia("(prefers-reduced-motion: reduce)");
	motionMql.addEventListener("change", refresh);
	const connection = (navigator as NavigatorWithHints).connection;
	connection?.addEventListener?.("change", refresh);

	document.addEventListener("astro:before-swap", (event) => {
		const swapEvent = event as Event & { newDocument?: Document };
		if (!swapEvent.newDocument) return;
		const current = document.documentElement;
		const next = swapEvent.newDocument.documentElement;
		for (const name of [
			"data-tea-perf",
			"data-tea-blur",
			"data-tea-motion",
			"data-tea-preload",
			"data-tea-music-bg",
			"data-tea-feed-cols",
			"data-tea-card-covers",
			"data-tea-card-excerpt",
			"data-tea-card-tags",
			"data-tea-font-size",
			"data-tea-line-height",
			"data-tea-focus-reading",
		]) {
			const value = current.getAttribute(name);
			if (value) next.setAttribute(name, value);
		}
	});

	document.addEventListener("astro:after-swap", () => {
		applySitePreferences(readSitePreferences(), false);
	});
}
