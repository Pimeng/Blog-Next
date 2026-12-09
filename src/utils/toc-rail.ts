export interface TocHeadingTarget {
	el: HTMLElement;
	link: HTMLAnchorElement;
	text: string;
}

export function buildTocRailPath(
	nav: HTMLElement,
	trackSvg: SVGSVGElement,
	activeSvg: SVGSVGElement,
	trackPath: SVGPathElement,
	activePath: SVGPathElement,
	links: HTMLAnchorElement[],
	levelAttr: "tocLevel" | "mobileTocLevel",
): void {
	if (links.length === 0) return;
	const navRect = nav.getBoundingClientRect();
	const height = nav.scrollHeight;
	if (navRect.width <= 0 || height <= 0) return;

	const parts: string[] = [];
	links.forEach((link, idx) => {
		const level = Number(link.dataset[levelAttr] || 0);
		const x = 3 + level * 12;
		const top = link.offsetTop;
		const bottom = top + link.offsetHeight;
		const pad = 4;

		if (idx === 0) {
			parts.push(`M ${x} ${top + pad}`);
			parts.push(`L ${x} ${bottom - pad}`);
		} else {
			const prevLevel = Number(links[idx - 1].dataset[levelAttr] || 0);
			const prevX = 3 + prevLevel * 12;
			if (prevX !== x) {
				parts.push(`L ${x} ${top + pad}`);
			}
			parts.push(`L ${x} ${bottom - pad}`);
		}
	});

	const d = parts.join(" ");
	trackPath.setAttribute("d", d);
	activePath.setAttribute("d", d);
	const viewBox = `0 0 ${Math.max(1, navRect.width)} ${Math.max(1, height)}`;
	trackSvg.setAttribute("viewBox", viewBox);
	activeSvg.setAttribute("viewBox", viewBox);
}

export interface TocActiveComputeResult {
	activeIndex: number;
	visibleIndices: Set<number>;
	minTop: number;
	maxBottom: number;
	totalHeight: number;
}

export function computeActiveTocHeadings(
	nav: HTMLElement,
	headingEls: TocHeadingTarget[],
	triggerOffset: number,
	viewportHeight: number,
): TocActiveComputeResult {
	let activeIndex = 0;
	for (let i = 0; i < headingEls.length; i++) {
		if (headingEls[i].el.getBoundingClientRect().top <= triggerOffset) {
			activeIndex = i;
		} else {
			break;
		}
	}

	const visibleIndices = new Set<number>([activeIndex]);
	for (let i = activeIndex + 1; i < headingEls.length; i++) {
		const top = headingEls[i].el.getBoundingClientRect().top;
		if (top > triggerOffset && top < viewportHeight * 0.58) {
			visibleIndices.add(i);
		} else {
			break;
		}
	}

	let minTop = Number.POSITIVE_INFINITY;
	let maxBottom = 0;
	headingEls.forEach((item, idx) => {
		if (visibleIndices.has(idx)) {
			minTop = Math.min(minTop, item.link.offsetTop + 3);
			maxBottom = Math.max(
				maxBottom,
				item.link.offsetTop + item.link.offsetHeight - 3,
			);
		}
	});

	return {
		activeIndex,
		visibleIndices,
		minTop,
		maxBottom,
		totalHeight: nav.scrollHeight || 1,
	};
}
