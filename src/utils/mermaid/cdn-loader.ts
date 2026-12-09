export interface MermaidAPI {
	initialize: (config: Record<string, unknown>) => void;
	render: (id: string, code: string) => Promise<{ svg: string }>;
}

export interface SvgPanZoomInstance {
	destroy: () => void;
	zoomIn: () => void;
	zoomOut: () => void;
	resetZoom: () => void;
	resetPan: () => void;
	center: () => void;
}

export type SvgPanZoomFactory = (
	svg: SVGElement,
	options: Record<string, unknown>,
) => SvgPanZoomInstance;

export interface MermaidWindow extends Window {
	mermaidInitialized?: boolean;
	mermaid?: MermaidAPI;
	svgPanZoom?: SvgPanZoomFactory;
}

export interface MermaidContainerElement extends HTMLElement {
	_panZoomInstance?: SvgPanZoomInstance | null;
}

export function waitForMermaid(timeout = 10000): Promise<MermaidAPI> {
	return new Promise((resolve, reject) => {
		const startTime = Date.now();
		const win = window as MermaidWindow;

		function check() {
			if (win.mermaid && typeof win.mermaid.initialize === "function") {
				resolve(win.mermaid);
			} else if (Date.now() - startTime > timeout) {
				reject(new Error("Mermaid library failed to load within timeout"));
			} else {
				setTimeout(check, 100);
			}
		}

		check();
	});
}

export async function loadMermaid(): Promise<void> {
	const win = window as MermaidWindow;
	if (typeof win.mermaid !== "undefined") {
		return;
	}

	return new Promise((resolve, reject) => {
		const script = document.createElement("script");
		script.src =
			"https://cdnjs.cloudflare.com/ajax/libs/mermaid/11.12.0/mermaid.min.js";

		script.onload = () => {
			resolve();
		};

		script.onerror = (error) => {
			console.error("Failed to load Mermaid library:", error);
			const fallbackScript = document.createElement("script");
			fallbackScript.src =
				"https://unpkg.com/mermaid@11.12.0/dist/mermaid.min.js";

			fallbackScript.onload = () => {
				resolve();
			};

			fallbackScript.onerror = () => {
				reject(
					new Error("Failed to load Mermaid from both primary and fallback CDNs"),
				);
			};

			document.head.appendChild(fallbackScript);
		};

		document.head.appendChild(script);
	});
}

export async function loadSvgPanZoom(): Promise<void> {
	const win = window as MermaidWindow;
	if (typeof win.svgPanZoom !== "undefined") {
		return;
	}

	return new Promise((resolve) => {
		const script = document.createElement("script");
		script.src =
			"https://unpkg.com/svg-pan-zoom@3.6.2/dist/svg-pan-zoom.min.js";
		script.onload = () => resolve();

		script.onerror = () => {
			const fallbackScript = document.createElement("script");
			fallbackScript.src =
				"https://cdn.jsdelivr.net/npm/svg-pan-zoom@3.6.2/dist/svg-pan-zoom.min.js";

			fallbackScript.onload = () => resolve();
			fallbackScript.onerror = () => {
				console.warn(
					"Failed to load svg-pan-zoom, pan/zoom features will be unavailable",
				);
				resolve();
			};

			document.head.appendChild(fallbackScript);
		};

		document.head.appendChild(script);
	});
}
