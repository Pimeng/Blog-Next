import type { MermaidContainerElement, MermaidWindow } from "./cdn-loader";
import { openFullscreen } from "./fullscreen";

export function destroyAllPanZoom(): void {
	const containers = document.querySelectorAll<MermaidContainerElement>(
		".mermaid-diagram-container[data-panzoom-init]",
	);
	containers.forEach((container) => {
		if (container._panZoomInstance) {
			try {
				container._panZoomInstance.destroy();
			} catch {
				// ignore
			}
			container._panZoomInstance = null;
		}
		const controls = container.querySelector(".mermaid-controls");
		if (controls) {
			controls.remove();
		}
		container.removeAttribute("data-panzoom-init");
	});
}

export function initPanZoom(): void {
	const win = window as MermaidWindow;
	if (typeof win.svgPanZoom !== "function") {
		return;
	}

	const containers = document.querySelectorAll<MermaidContainerElement>(
		".mermaid-diagram-container",
	);

	containers.forEach((container) => {
		if (container.hasAttribute("data-panzoom-init")) {
			return;
		}

		const svgElement = container.querySelector<SVGElement>(".mermaid svg");
		if (!svgElement || !svgElement.getAttribute("viewBox")) {
			return;
		}

		const rect = svgElement.getBoundingClientRect();
		svgElement.setAttribute("width", `${rect.width}px`);
		svgElement.setAttribute("height", `${rect.height}px`);
		svgElement.style.maxWidth = "none";
		svgElement.style.height = "";

		try {
			const panZoomInstance = win.svgPanZoom!(svgElement, {
				panEnabled: true,
				zoomEnabled: true,
				controlIconsEnabled: false,
				mouseWheelZoomEnabled: true,
				dblClickZoomEnabled: true,
				minZoom: 0.5,
				maxZoom: 5,
				fit: true,
				center: true,
				zoomScaleSensitivity: 0.3,
			});

			container._panZoomInstance = panZoomInstance;
			container.setAttribute("data-panzoom-init", "true");

			const controlsDiv = document.createElement("div");
			controlsDiv.className = "mermaid-controls";

			const buttons: Array<{
				label: string;
				title: string;
				action: () => void;
			}> = [
				{ label: "+", title: "放大", action: () => panZoomInstance.zoomIn() },
				{
					label: "\u2212",
					title: "缩小",
					action: () => panZoomInstance.zoomOut(),
				},
				{
					label: "\u21BA",
					title: "重置",
					action: () => {
						panZoomInstance.resetZoom();
						panZoomInstance.resetPan();
						panZoomInstance.center();
					},
				},
				{
					label: "\u26F6",
					title: "全屏",
					action: () => openFullscreen(container),
				},
			];

			buttons.forEach((btn) => {
				const button = document.createElement("button");
				button.className = "mermaid-ctrl-btn";
				button.textContent = btn.label;
				button.title = btn.title;
				button.addEventListener("click", (e) => {
					e.preventDefault();
					e.stopPropagation();
					btn.action();
				});
				controlsDiv.appendChild(button);
			});

			container.appendChild(controlsDiv);
		} catch (e) {
			console.warn("Failed to initialize svg-pan-zoom for a diagram:", e);
		}
	});
}
