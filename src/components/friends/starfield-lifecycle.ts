export interface FxCanvasSyncResult {
	fxW: number;
	fxH: number;
	fxCtx: CanvasRenderingContext2D | null;
}

export function syncFxCanvas(
	fxCanvasEl: HTMLCanvasElement,
	isMobile: boolean,
	currentCtx: CanvasRenderingContext2D | null,
): FxCanvasSyncResult {
	const vw = Math.max(
		320,
		Math.round(document.documentElement.clientWidth || window.innerWidth),
	);
	const vh = Math.max(
		480,
		Math.round(window.innerHeight || document.documentElement.clientHeight),
	);
	const fxDpr = isMobile ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
	const targetW = Math.round(vw * fxDpr);
	const targetH = Math.round(vh * fxDpr);
	let fxCtx = currentCtx;

	if (fxCanvasEl.width !== targetW || fxCanvasEl.height !== targetH) {
		fxCanvasEl.width = targetW;
		fxCanvasEl.height = targetH;
		fxCtx = fxCanvasEl.getContext("2d");
		if (fxCtx) fxCtx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
	} else if (!fxCtx) {
		fxCtx = fxCanvasEl.getContext("2d");
		if (fxCtx) fxCtx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
	}

	return { fxW: vw, fxH: vh, fxCtx };
}

export interface StarfieldCanvasMeasureResult {
	isMobile: boolean;
	stageW: number;
	stageH: number;
	starCtx: CanvasRenderingContext2D | null;
	sizeChanged: boolean;
}

export function measureStarfieldCanvas(
	canvasEl: HTMLCanvasElement,
	measureEl: HTMLElement,
	currentW: number,
	currentH: number,
	currentCtx: CanvasRenderingContext2D | null,
): StarfieldCanvasMeasureResult {
	const isMobile =
		typeof window !== "undefined" &&
		(window.innerWidth <= 768 ||
			window.matchMedia("(pointer: coarse)").matches);

	const rect = measureEl.getBoundingClientRect();
	const maxViewportH =
		typeof window !== "undefined"
			? Math.max(520, Math.round(window.innerHeight))
			: 900;
	const stageW = Math.max(320, Math.round(rect.width));
	const stageH = Math.min(maxViewportH, Math.max(520, Math.round(rect.height)));

	const sizeChanged = stageW !== currentW || stageH !== currentH || !currentCtx;
	let starCtx = currentCtx;

	if (sizeChanged) {
		const starDpr = isMobile
			? Math.min(1.5, window.devicePixelRatio || 1)
			: Math.min(2, window.devicePixelRatio || 1);
		canvasEl.width = Math.round(stageW * starDpr);
		canvasEl.height = Math.round(stageH * starDpr);
		starCtx = canvasEl.getContext("2d");
		if (starCtx) starCtx.setTransform(starDpr, 0, 0, starDpr, 0, 0);
	}

	return { isMobile, stageW, stageH, starCtx, sizeChanged };
}

export interface StarfieldEnvironmentDeps {
	getObserveSizeEl: () => HTMLElement | undefined;
	getStageEl: () => HTMLDivElement | undefined;
	getHasActiveEffects: () => boolean;
	hasWarpPortal: () => boolean;
	syncSize: () => void;
	syncFxCanvasSize: () => void;
	onThemeChange: (isDark: boolean) => void;
	onReducedMotionChange: (reduced: boolean) => void;
	onStageVisibleChange: (visible: boolean) => void;
	onDocumentVisibleChange: (visible: boolean) => void;
	onPauseForThemeTransition: () => void;
	onKeydown: (e: KeyboardEvent) => void;
	onPageShow: (e: PageTransitionEvent) => void;
	checkBackForwardReturn: () => void;
	resumeLoop: () => void;
}

export interface StarfieldEnvironmentController {
	isEntranceSettled: () => boolean;
	isThemeTransitioning: () => boolean;
	settleEntranceNow: () => void;
	mount: () => () => void;
}

export function createStarfieldEnvironment(
	deps: StarfieldEnvironmentDeps,
): StarfieldEnvironmentController {
	let entranceSettled = false;
	let entranceTimerId: number | null = null;
	let themeTransitioning = false;
	let themeTransitionTimerId: number | null = null;
	let currentDark = true;

	function endThemeTransitionPause(): void {
		if (themeTransitionTimerId !== null) {
			window.clearTimeout(themeTransitionTimerId);
			themeTransitionTimerId = null;
		}
		if (themeTransitioning) {
			themeTransitioning = false;
			deps.resumeLoop();
		}
	}

	function settleEntranceNow(): void {
		if (entranceSettled) return;
		entranceSettled = true;
		if (entranceTimerId !== null) {
			window.clearTimeout(entranceTimerId);
			entranceTimerId = null;
		}
		deps.resumeLoop();
	}

	function mount(): () => void {
		const syncTheme = () => {
			const nextDark = document.documentElement.classList.contains("dark");
			if (nextDark !== currentDark) {
				currentDark = nextDark;
				deps.onThemeChange(nextDark);
			}
			if (document.documentElement.hasAttribute("data-tea-theme-transition")) {
				themeTransitioning = true;
				deps.onPauseForThemeTransition();
				if (themeTransitionTimerId !== null) {
					window.clearTimeout(themeTransitionTimerId);
				}
				themeTransitionTimerId = window.setTimeout(endThemeTransitionPause, 760);
			}
		};

		currentDark = document.documentElement.classList.contains("dark");
		deps.onThemeChange(currentDark);

		const themeObserver = new MutationObserver(syncTheme);
		themeObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["class"],
		});
		window.addEventListener("tea:theme-change", syncTheme);
		window.addEventListener("tea:theme-transition-end", endThemeTransitionPause);

		const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
		const isMotionReduced = () =>
			mql.matches ||
			document.documentElement.dataset.teaMotion === "reduced" ||
			document.documentElement.dataset.teaPerf === "smooth";
		const onMql = () => deps.onReducedMotionChange(isMotionReduced());
		deps.onReducedMotionChange(isMotionReduced());
		mql.addEventListener("change", onMql);
		window.addEventListener("tea:preferences-change", onMql);

		deps.syncSize();
		const ro = new ResizeObserver(() => deps.syncSize());
		const sizeEl = deps.getObserveSizeEl() || deps.getStageEl();
		if (sizeEl) ro.observe(sizeEl);

		const stageEl = deps.getStageEl();
		const io =
			typeof IntersectionObserver !== "undefined" && stageEl
				? new IntersectionObserver(
						(entries) => {
							const visible = entries[0]?.isIntersecting ?? true;
							deps.onStageVisibleChange(visible);
							if (visible) deps.resumeLoop();
						},
						{ threshold: 0.01 },
					)
				: null;
		if (io && stageEl) io.observe(stageEl);

		const onVisibilityChange = () => {
			const visible = !document.hidden;
			deps.onDocumentVisibleChange(visible);
			if (visible) deps.resumeLoop();
		};
		const onWindowResize = () => {
			if (deps.getHasActiveEffects()) {
				deps.syncFxCanvasSize();
			}
		};

		deps.checkBackForwardReturn();

		document.addEventListener("visibilitychange", onVisibilityChange);
		window.addEventListener("resize", onWindowResize, { passive: true });
		window.addEventListener("keydown", deps.onKeydown);
		window.addEventListener("pageshow", deps.onPageShow);

		if (deps.hasWarpPortal() || isMotionReduced()) {
			settleEntranceNow();
		} else {
			entranceTimerId = window.setTimeout(() => settleEntranceNow(), 300);
		}

		return () => {
			if (entranceTimerId !== null) window.clearTimeout(entranceTimerId);
			if (themeTransitionTimerId !== null) {
				window.clearTimeout(themeTransitionTimerId);
			}
			themeObserver.disconnect();
			window.removeEventListener("tea:theme-change", syncTheme);
			window.removeEventListener(
				"tea:theme-transition-end",
				endThemeTransitionPause,
			);
			mql.removeEventListener("change", onMql);
			window.removeEventListener("tea:preferences-change", onMql);
			ro.disconnect();
			io?.disconnect();
			document.removeEventListener("visibilitychange", onVisibilityChange);
			window.removeEventListener("resize", onWindowResize);
			window.removeEventListener("keydown", deps.onKeydown);
			window.removeEventListener("pageshow", deps.onPageShow);
		};
	}

	return {
		isEntranceSettled: () => entranceSettled,
		isThemeTransitioning: () => themeTransitioning,
		settleEntranceNow,
		mount,
	};
}
