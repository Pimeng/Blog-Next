import type { MermaidWindow, SvgPanZoomInstance } from "./cdn-loader";

export function openFullscreen(container: HTMLElement): void {
	const svgElement = container.querySelector<SVGElement>(".mermaid svg");
	if (!svgElement) return;

	const win = window as MermaidWindow;
	const overlay = document.createElement("div");
	overlay.className = "mermaid-fullscreen-overlay";

	const content = document.createElement("div");
	content.className = "mermaid-fs-content";

	const clonedSvg = svgElement.cloneNode(true) as SVGElement;
	clonedSvg.style.filter = "";
	clonedSvg.setAttribute("width", "100%");
	clonedSvg.setAttribute("height", "100%");
	clonedSvg.style.maxWidth = "none";
	content.appendChild(clonedSvg);

	const fsControls = document.createElement("div");
	fsControls.className = "mermaid-fs-controls";

	let fsInstance: SvgPanZoomInstance | null = null;

	const escHandler = (e: KeyboardEvent) => {
		if (e.key === "Escape") {
			closeOverlay();
		}
	};

	const closeOverlay = () => {
		if (fsInstance) {
			try {
				fsInstance.destroy();
			} catch {
				// ignore
			}
		}
		overlay.remove();
		document.removeEventListener("keydown", escHandler);
	};

	const fsButtons: Array<{ label: string; title: string; action: () => void }> =
		[
			{ label: "+", title: "放大", action: () => fsInstance?.zoomIn() },
			{ label: "\u2212", title: "缩小", action: () => fsInstance?.zoomOut() },
			{
				label: "\u21BA",
				title: "重置",
				action: () => {
					if (fsInstance) {
						fsInstance.resetZoom();
						fsInstance.resetPan();
						fsInstance.center();
					}
				},
			},
			{ label: "\u2715", title: "关闭", action: closeOverlay },
		];

	fsButtons.forEach((btn) => {
		const button = document.createElement("button");
		button.className = "mermaid-ctrl-btn";
		button.textContent = btn.label;
		button.title = btn.title;
		button.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			btn.action();
		});
		fsControls.appendChild(button);
	});

	overlay.appendChild(content);
	overlay.appendChild(fsControls);
	document.body.appendChild(overlay);

	overlay.addEventListener("click", (e) => {
		if (e.target === overlay) {
			closeOverlay();
		}
	});

	document.addEventListener("keydown", escHandler);

	requestAnimationFrame(() => {
		if (typeof win.svgPanZoom !== "function") return;
		try {
			fsInstance = win.svgPanZoom(clonedSvg, {
				panEnabled: true,
				zoomEnabled: true,
				controlIconsEnabled: false,
				mouseWheelZoomEnabled: true,
				dblClickZoomEnabled: true,
				minZoom: 0.3,
				maxZoom: 10,
				fit: true,
				center: true,
				zoomScaleSensitivity: 0.3,
			});
		} catch (e) {
			console.warn("Failed to initialize fullscreen pan-zoom:", e);
		}
	});
}
