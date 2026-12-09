import { type MermaidWindow, waitForMermaid } from "./cdn-loader";
import { destroyAllPanZoom, initPanZoom } from "./pan-zoom";

let isRendering = false;
let retryCount = 0;
const MAX_RETRIES = 3;
const RETRY_DELAY = 1000;

export function resetMermaidRetryCount(): void {
	retryCount = 0;
}

export async function renderMermaidDiagrams(): Promise<void> {
	if (isRendering) return;

	const win = window as MermaidWindow;
	if (!win.mermaid || typeof win.mermaid.render !== "function") {
		console.warn("Mermaid not available, skipping render");
		return;
	}

	isRendering = true;
	destroyAllPanZoom();

	try {
		const mermaidElements = document.querySelectorAll<HTMLElement>(
			".mermaid[data-mermaid-code]",
		);

		if (mermaidElements.length === 0) {
			isRendering = false;
			return;
		}

		await new Promise((resolve) => setTimeout(resolve, 100));

		const isDark = document.documentElement.classList.contains("dark");
		const theme = isDark ? "dark" : "default";

		win.mermaid.initialize({
			startOnLoad: false,
			theme,
			themeVariables: {
				fontFamily: "inherit",
				fontSize: "16px",
				primaryColor: isDark ? "#ffffff" : "#000000",
				primaryTextColor: isDark ? "#ffffff" : "#000000",
				primaryBorderColor: isDark ? "#ffffff" : "#000000",
				lineColor: isDark ? "#ffffff" : "#000000",
				secondaryColor: isDark ? "#333333" : "#f0f0f0",
				tertiaryColor: isDark ? "#555555" : "#e0e0e0",
			},
			securityLevel: "loose",
			errorLevel: "warn",
			logLevel: "error",
		});

		const renderPromises = Array.from(mermaidElements).map(
			async (element, index) => {
				let attempts = 0;
				const maxAttempts = 3;

				while (attempts < maxAttempts) {
					try {
						const code = element.getAttribute("data-mermaid-code");
						if (!code) break;

						element.innerHTML =
							'<div class="mermaid-loading">Rendering diagram...</div>';

						const { svg } = await win.mermaid!.render(
							`mermaid-${Date.now()}-${index}-${attempts}`,
							code,
						);

						element.innerHTML = svg;

						const svgElement = element.querySelector("svg");
						if (svgElement) {
							svgElement.setAttribute("width", "100%");
							svgElement.removeAttribute("height");
							svgElement.style.maxWidth = "100%";
							svgElement.style.height = "auto";
							svgElement.style.filter = isDark
								? "brightness(0.9) contrast(1.1)"
								: "none";
						}

						break;
					} catch (error) {
						attempts++;
						console.warn(
							`Mermaid rendering attempt ${attempts} failed for element ${index}:`,
							error,
						);

						if (attempts >= maxAttempts) {
							console.error(
								`Failed to render Mermaid diagram after ${maxAttempts} attempts:`,
								error,
							);
							element.innerHTML = `
								<div class="mermaid-error">
									<p>Failed to render diagram after ${maxAttempts} attempts.</p>
									<button onclick="location.reload()" style="margin-top: 8px; padding: 4px 8px; background: var(--primary); color: white; border: none; border-radius: 4px; cursor: pointer;">
										Retry Page
									</button>
								</div>
							`;
						} else {
							await new Promise((resolve) =>
								setTimeout(resolve, 500 * attempts),
							);
						}
					}
				}
			},
		);

		await Promise.all(renderPromises);
		retryCount = 0;
		initPanZoom();
	} catch (error) {
		console.error("Error in renderMermaidDiagrams:", error);
		if (retryCount < MAX_RETRIES) {
			retryCount++;
			setTimeout(() => void renderMermaidDiagrams(), RETRY_DELAY * retryCount);
		}
	} finally {
		isRendering = false;
	}
}

export async function initializeMermaid(): Promise<void> {
	try {
		const mermaid = await waitForMermaid();
		mermaid.initialize({
			startOnLoad: false,
			theme: "default",
			themeVariables: {
				fontFamily: "inherit",
				fontSize: "16px",
			},
			securityLevel: "loose",
			errorLevel: "warn",
			logLevel: "error",
		});
		await renderMermaidDiagrams();
	} catch (error) {
		console.error("Failed to initialize Mermaid:", error);
		if (retryCount < MAX_RETRIES) {
			retryCount++;
			setTimeout(() => void initializeMermaid(), RETRY_DELAY * retryCount);
		}
	}
}
