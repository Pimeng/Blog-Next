import {
	loadMermaid,
	loadSvgPanZoom,
	type MermaidWindow,
} from "./cdn-loader";
import {
	initializeMermaid,
	renderMermaidDiagrams,
	resetMermaidRetryCount,
} from "./renderer";

let currentTheme: string | null = null;
let listenersBound = false;
let libsLoadedPromise: Promise<void> | null = null;

function hasThemeChanged(): boolean {
	const isDark = document.documentElement.classList.contains("dark");
	const newTheme = isDark ? "dark" : "default";
	if (currentTheme !== newTheme) {
		currentTheme = newTheme;
		return true;
	}
	return false;
}

function setupObservers(): void {
	if (listenersBound) return;
	listenersBound = true;

	const observer = new MutationObserver((mutations) => {
		mutations.forEach((mutation) => {
			if (
				mutation.type === "attributes" &&
				mutation.attributeName === "class"
			) {
				const target = mutation.target as HTMLElement;
				const wasDark = mutation.oldValue
					? mutation.oldValue.includes("dark")
					: false;
				const isDark = target.classList.contains("dark");

				if (wasDark !== isDark && hasThemeChanged()) {
					setTimeout(() => void renderMermaidDiagrams(), 150);
				}
			}
		});
	});

	observer.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ["class"],
		attributeOldValue: true,
	});

	document.addEventListener("astro:page-load", () => {
		currentTheme = null;
		resetMermaidRetryCount();
		if (hasThemeChanged()) {
			setTimeout(() => void renderMermaidDiagrams(), 100);
		}
	});

	document.addEventListener("visibilitychange", () => {
		if (!document.hidden && document.querySelector(".mermaid[data-mermaid-code]")) {
			setTimeout(() => void renderMermaidDiagrams(), 200);
		}
	});
}

export async function initMermaidSystem(): Promise<void> {
	const win = window as MermaidWindow;
	if (win.mermaidInitialized) {
		return;
	}
	win.mermaidInitialized = true;

	try {
		setupObservers();
		currentTheme = document.documentElement.classList.contains("dark")
			? "dark"
			: "default";

		if (!libsLoadedPromise) {
			libsLoadedPromise = Promise.all([loadMermaid(), loadSvgPanZoom()]).then(
				() => undefined,
			);
		}
		await libsLoadedPromise;
		await initializeMermaid();
	} catch (error) {
		console.error("Failed to initialize Mermaid system:", error);
	}
}
