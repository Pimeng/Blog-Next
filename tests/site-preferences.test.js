import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import {
	DEFAULT_SITE_PREFERENCES as defaults,
	initSitePreferences,
	SITE_PREFERENCES_STORAGE_KEY as key,
	readSitePreferences,
	SITE_PREFERENCES_EVENT,
	saveSitePreferences,
} from "../src/utils/site-preferences";

// Run the actual synchronous <head> script, before the deferred module.
const layout = readFileSync(
	new URL("../src/layouts/Layout.astro", import.meta.url),
	"utf8",
);
const head = layout.split("</head>")[0];
const bootstrap = [
	...head.matchAll(/<script is:inline>([\s\S]*?)<\/script>/g),
].find(([, code]) => code.includes(key))?.[1];
const originalNavigator = globalThis.navigator;

afterEach(() => {
	delete globalThis.window;
	delete globalThis.document;
	globalThis.navigator = originalNavigator;
});

function createDocument() {
	const dataset = {};
	const field = (name) =>
		name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
	return Object.assign(new EventTarget(), {
		documentElement: {
			dataset,
			getAttribute: (name) => dataset[field(name)] ?? null,
			setAttribute: (name, value) => {
				dataset[field(name)] = value;
			},
		},
		getElementById: () => null,
		querySelector: () => null,
	});
}

function browser(raw = null) {
	const events = [];
	const motion = Object.assign(new EventTarget(), { matches: false });
	const connection = Object.assign(new EventTarget(), { saveData: false });
	const storage = {
		raw,
		reads: 0,
		writes: 0,
		getItem(name) {
			expect(name).toBe(key);
			this.reads++;
			return this.raw;
		},
		setItem(name, value) {
			expect(name).toBe(key);
			this.writes++;
			if (this.full) throw new DOMException("full", "QuotaExceededError");
			this.raw = value;
		},
	};
	globalThis.navigator = {
		hardwareConcurrency: 8,
		deviceMemory: 8,
		connection,
	};
	globalThis.document = createDocument();
	globalThis.window = Object.assign(new EventTarget(), {
		localStorage: storage,
		matchMedia: () => motion,
	});
	window.addEventListener(SITE_PREFERENCES_EVENT, (e) => events.push(e.detail));
	return {
		events,
		motion,
		connection,
		storage,
		head() {
			expect(bootstrap).toBeString();
			runInNewContext(bootstrap, {
				window,
				document,
				navigator,
				get localStorage() {
					return window.localStorage;
				},
			});
		},
		sync(newValue, name = key, storageArea = storage) {
			window.dispatchEvent(
				Object.assign(new Event("storage"), {
					key: name,
					newValue,
					storageArea,
				}),
			);
		},
	};
}

const custom = {
	...defaults,
	performanceMode: "balanced",
	glassEffect: false,
	reduceMotion: true,
	preloadMode: "off",
	autoPlayMusic: true,
	musicDynamicBackground: false,
	feedColumns: "3",
	cardCovers: false,
	cardExcerpts: false,
	cardTags: false,
	readingFontSize: "xlarge",
	readingLineHeight: "loose",
	focusReading: true,
};
const attrs = {
	teaPerf: "balanced",
	teaBlur: "off",
	teaMotion: "reduced",
	teaPreload: "off",
	teaMusicBg: "static",
	teaFeedCols: "3",
	teaCardCovers: "off",
	teaCardExcerpt: "off",
	teaCardTags: "off",
	teaFontSize: "xlarge",
	teaLineHeight: "loose",
	teaFocusReading: "on",
};

test("first paint and repeated initialization agree and only read storage once", () => {
	const page = browser(JSON.stringify(custom));
	page.head();
	expect(document.documentElement.dataset).toEqual(attrs);
	// Rewriting identical attributes would still trigger mutation observers.
	Object.freeze(document.documentElement.dataset);
	initSitePreferences();
	initSitePreferences();
	expect(readSitePreferences()).toEqual(custom);
	expect(document.documentElement.dataset).toEqual(attrs);
	expect(page.events).toHaveLength(0);
	expect(page.storage.reads).toBe(1);
	expect(page.storage.writes).toBe(0);
});

test("invalid data and blocked reads produce stable defaults before hydration", () => {
	for (const raw of [
		null,
		"{",
		"null",
		"[]",
		"false",
		'{"readingFontSize":"huge","glassEffect":0}',
		"blocked",
	]) {
		const page = browser(raw);
		if (raw === "blocked")
			page.storage.getItem = () => {
				throw new DOMException("denied", "SecurityError");
			};
		page.connection.saveData = true;
		page.head();
		const first = { ...document.documentElement.dataset };
		expect(first).toMatchObject({
			teaFontSize: "medium",
			teaPerf: "smooth",
			teaMusicBg: "static",
			teaBlur: "on",
		});
		initSitePreferences();
		expect(readSitePreferences()).toEqual(defaults);
		expect(document.documentElement.dataset).toEqual(first);
		if (raw !== "blocked") expect(page.storage.reads).toBe(1);
	}
});

test("a failed save survives panel reads, Astro swaps and replay of the inline script", () => {
	const old = JSON.stringify({ readingFontSize: "small" });
	const page = browser(old);
	page.head();
	initSitePreferences();
	page.storage.full = true;
	saveSitePreferences(custom);
	expect(page.storage.raw).toBe(old);
	expect(readSitePreferences()).toEqual(custom);
	const newDocument = createDocument();
	document.dispatchEvent(
		Object.assign(new Event("astro:before-swap"), { newDocument }),
	);
	expect(newDocument.documentElement.dataset).toEqual(attrs);
	document.documentElement = newDocument.documentElement;
	// A router or another handler can drop an attribute mid-swap.
	delete document.documentElement.dataset.teaFontSize;
	document.dispatchEvent(new Event("astro:after-swap"));
	page.head();
	expect(document.documentElement.dataset).toEqual(attrs);
	expect(page.events).toHaveLength(1);
	expect(page.storage.reads).toBe(1);
	expect(page.storage.writes).toBe(1);
});

test("environment changes recompute auto tier without losing unsaved preferences", () => {
	const page = browser();
	page.storage.full = true;
	initSitePreferences();
	initSitePreferences();
	const prefs = { ...defaults, readingFontSize: "large", preloadMode: "hover" };
	saveSitePreferences(prefs);
	page.connection.saveData = true;
	page.connection.dispatchEvent(new Event("change"));
	expect(document.documentElement.dataset.teaMusicBg).toBe("static");
	page.connection.saveData = false;
	page.connection.dispatchEvent(new Event("change"));
	page.motion.matches = true;
	page.motion.dispatchEvent(new Event("change"));
	expect(page.events.map((e) => e.tier)).toEqual([
		"full",
		"smooth",
		"full",
		"smooth",
	]);
	expect(document.documentElement.dataset).toMatchObject({
		teaMotion: "reduced",
		teaFontSize: "large",
		teaPreload: "hover",
	});
	expect(readSitePreferences()).toEqual(prefs);
	expect(page.storage.reads).toBe(1);
	expect(page.storage.writes).toBe(1);
});

test("storage events replace the snapshot, including removal and clear, without echoing", () => {
	const page = browser();
	initSitePreferences();
	page.sync(JSON.stringify(custom));
	expect(readSitePreferences()).toEqual(custom);
	expect(document.documentElement.dataset).toEqual(attrs);
	page.sync(null, "other");
	page.sync(null, key, {});
	page.sync("{");
	expect(page.events).toHaveLength(1);
	expect(readSitePreferences()).toEqual(custom);
	page.sync(null);
	expect(readSitePreferences()).toEqual(defaults);
	page.sync(
		'{"readingFontSize":"small","feedColumns":9,"reduceMotion":"true"}',
	);
	expect(readSitePreferences()).toEqual({
		...defaults,
		readingFontSize: "small",
	});
	page.sync(null, null);
	expect(readSitePreferences()).toEqual(defaults);
	expect(page.events).toHaveLength(4);
	expect(page.storage.writes).toBe(0);
});

test("callers, readers and event consumers cannot mutate the snapshot", () => {
	const page = browser();
	const input = { ...custom };
	saveSitePreferences(input);
	input.feedColumns = "1";
	page.events[0].preferences.cardCovers = true;
	readSitePreferences().focusReading = false;
	initSitePreferences();
	expect(readSitePreferences()).toEqual(custom);
	expect(JSON.parse(page.storage.raw)).toEqual(custom);
	expect(page.storage.reads).toBe(0);
});

test("storage changes between first paint, an early island read and init are not missed", () => {
	const page = browser();
	page.head();
	page.sync(JSON.stringify(custom));
	expect(readSitePreferences()).toEqual(custom);
	page.sync('{"readingFontSize":"large"}');
	initSitePreferences();
	expect(readSitePreferences()).toEqual({
		...defaults,
		readingFontSize: "large",
	});
	expect(document.documentElement.dataset.teaFontSize).toBe("large");
	expect(page.events).toHaveLength(0);
	expect(page.storage.reads).toBe(1);
});

test("denied localStorage getter allows saving and resetting in memory", () => {
	const page = browser();
	Object.defineProperty(window, "localStorage", {
		get() {
			throw new DOMException("denied", "SecurityError");
		},
	});
	page.head();
	expect(document.documentElement.dataset.teaFontSize).toBe("medium");
	initSitePreferences();
	saveSitePreferences(custom);
	expect(readSitePreferences()).toEqual(custom);
	page.sync(null, "unrelated");
	page.motion.dispatchEvent(new Event("change"));
	expect(document.documentElement.dataset).toEqual(attrs);
	saveSitePreferences(defaults);
	expect(readSitePreferences()).toEqual(defaults);
	expect(document.documentElement.dataset.teaFontSize).toBe("medium");
});

test("a later explicit save persists accumulated edits after quota recovers", () => {
	const page = browser();
	initSitePreferences();
	page.storage.full = true;
	saveSitePreferences(custom);
	page.storage.full = false;
	const next = { ...readSitePreferences(), readingFontSize: "small" };
	saveSitePreferences(next);
	expect(JSON.parse(page.storage.raw)).toEqual({
		...custom,
		readingFontSize: "small",
	});
	expect(page.storage.writes).toBe(2);
	browser(page.storage.raw);
	initSitePreferences();
	expect(readSitePreferences()).toEqual(next);
});

test("SSR has no shared preference state", () => {
	saveSitePreferences(custom);
	initSitePreferences();
	const copy = readSitePreferences();
	copy.focusReading = true;
	expect(readSitePreferences()).toEqual(defaults);
	expect(defaults.focusReading).toBe(false);
});
