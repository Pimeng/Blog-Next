import { applyZoomAtPointToCamera } from "./cosmos-physics";
import { clamp } from "./helpers";
import type { CameraRigState } from "./types";
import { MAX_ZOOM, MIN_ZOOM } from "./types";

export interface SkyGestureDeps {
	getViewMode: () => "cosmos" | "grid";
	hasPickedCard: () => boolean;
	getStageEl: () => HTMLDivElement | undefined;
	getSkyLayerEl: () => HTMLDivElement | undefined;
	getStageSize: () => { stageW: number; stageH: number };
	getCam: () => CameraRigState;
	onCamMutated: () => void;
	onPanningChange: (panning: boolean, pinching: boolean) => void;
	onClearHover: () => void;
	settleEntranceNow: () => void;
	applyDriftTransforms: () => void;
}

export interface SkyGestureController {
	consumeSuppressedClick: () => boolean;
	handleWheel: (e: WheelEvent) => void;
	handlePointerDown: (e: PointerEvent) => void;
	handlePointerMove: (e: PointerEvent) => void;
	handlePointerUp: (e: PointerEvent) => void;
}

export function createSkyGestureController(
	deps: SkyGestureDeps,
): SkyGestureController {
	const activePointers = new Map<number, { x: number; y: number }>();
	let isSkyPointerDown = false;
	let isPanningSky = false;
	let isPinching = false;
	let skyPointerId = -1;
	let panStartX = 0;
	let panStartY = 0;
	let panLastX = 0;
	let panLastY = 0;
	let panLastTs = 0;
	let lastPinchDist = 0;
	let lastPinchMidX = 0;
	let lastPinchMidY = 0;
	let suppressNextCardClick = false;

	function setPanState(panning: boolean, pinching: boolean): void {
		if (isPanningSky !== panning || isPinching !== pinching) {
			isPanningSky = panning;
			isPinching = pinching;
			deps.onPanningChange(panning, pinching);
		} else {
			isPanningSky = panning;
			isPinching = pinching;
		}
	}

	function getTwoPointerMetrics(): {
		dist: number;
		midX: number;
		midY: number;
	} {
		const pts = Array.from(activePointers.values());
		const p1 = pts[0];
		const p2 = pts[1];
		const rect = deps.getStageEl()?.getBoundingClientRect();
		const ox = rect ? rect.left : 0;
		const oy = rect ? rect.top : 0;
		return {
			dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
			midX: (p1.x + p2.x) / 2 - ox,
			midY: (p1.y + p2.y) / 2 - oy,
		};
	}

	function handleWheel(e: WheelEvent): void {
		deps.settleEntranceNow();
		const stageEl = deps.getStageEl();
		if (deps.getViewMode() !== "cosmos" || deps.hasPickedCard() || !stageEl) {
			return;
		}
		e.preventDefault();

		const cam = deps.getCam();
		const rect = stageEl.getBoundingClientRect();
		cam.zoomAnchorX = e.clientX - rect.left;
		cam.zoomAnchorY = e.clientY - rect.top;
		cam.camFocusTarget = null;

		let dy = e.deltaY;
		if (e.deltaMode === 1) dy *= 32;
		else if (e.deltaMode === 2) dy *= 240;

		const sensitivity = e.ctrlKey ? 0.0085 : 0.00145;
		cam.camZoomTarget = clamp(
			cam.camZoomTarget * Math.exp(-dy * sensitivity),
			MIN_ZOOM,
			MAX_ZOOM,
		);
	}

	function handlePointerDown(e: PointerEvent): void {
		deps.settleEntranceNow();
		if (deps.getViewMode() !== "cosmos" || deps.hasPickedCard()) return;
		if (e.pointerType === "mouse" && e.button !== 0) return;

		const cam = deps.getCam();
		activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		cam.camVx = 0;
		cam.camVy = 0;
		cam.camFocusTarget = null;
		cam.camTargetX = cam.camX;
		cam.camTargetY = cam.camY;

		if (activePointers.size === 1) {
			isSkyPointerDown = true;
			setPanState(false, false);
			suppressNextCardClick = false;
			skyPointerId = e.pointerId;
			panStartX = e.clientX;
			panStartY = e.clientY;
			panLastX = e.clientX;
			panLastY = e.clientY;
			panLastTs = performance.now();
		} else if (activePointers.size === 2) {
			setPanState(true, true);
			suppressNextCardClick = true;
			deps.onClearHover();
			cam.camZoomTarget = cam.camZoom;
			const m = getTwoPointerMetrics();
			lastPinchDist = Math.max(10, m.dist);
			lastPinchMidX = m.midX;
			lastPinchMidY = m.midY;
			try {
				deps.getSkyLayerEl()?.setPointerCapture(e.pointerId);
			} catch {
				// ignore
			}
		}
	}

	function handlePointerMove(e: PointerEvent): void {
		if (!activePointers.has(e.pointerId)) return;
		if (e.pointerType === "mouse" && (e.buttons & 1) === 0) {
			handlePointerUp(e);
			return;
		}

		activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		const cam = deps.getCam();

		if (activePointers.size >= 2) {
			const m = getTwoPointerMetrics();
			const dist = Math.max(10, m.dist);

			if (!isPinching) {
				setPanState(true, true);
				suppressNextCardClick = true;
				deps.onClearHover();
				lastPinchDist = dist;
				lastPinchMidX = m.midX;
				lastPinchMidY = m.midY;
				return;
			}

			const panDx = m.midX - lastPinchMidX;
			const panDy = m.midY - lastPinchMidY;
			cam.camX -= panDx / cam.camZoom;
			cam.camY -= panDy / cam.camZoom;
			cam.camTargetX = cam.camX;
			cam.camTargetY = cam.camY;
			cam.camVelX = 0;
			cam.camVelY = 0;

			const { stageW, stageH } = deps.getStageSize();
			const nextZoom = clamp(
				cam.camZoom * (dist / Math.max(10, lastPinchDist)),
				MIN_ZOOM,
				MAX_ZOOM,
			);
			applyZoomAtPointToCamera(cam, nextZoom, m.midX, m.midY, stageW, stageH);
			cam.camZoomTarget = cam.camZoom;
			deps.onCamMutated();

			lastPinchDist = dist;
			lastPinchMidX = m.midX;
			lastPinchMidY = m.midY;
			deps.applyDriftTransforms();
			return;
		}

		if (!isSkyPointerDown || e.pointerId !== skyPointerId) return;

		const totalDist = Math.hypot(e.clientX - panStartX, e.clientY - panStartY);
		if (!isPanningSky) {
			if (totalDist < 6) return;
			setPanState(true, false);
			suppressNextCardClick = true;
			deps.onClearHover();
			try {
				deps.getSkyLayerEl()?.setPointerCapture(e.pointerId);
			} catch {
				// ignore
			}
			panLastX = e.clientX;
			panLastY = e.clientY;
			panLastTs = performance.now();
			return;
		}

		const now = performance.now();
		const dt = Math.max(0.004, Math.min(0.05, (now - panLastTs) / 1000));
		panLastTs = now;

		const dx = e.clientX - panLastX;
		const dy = e.clientY - panLastY;
		panLastX = e.clientX;
		panLastY = e.clientY;

		cam.camTargetX -= dx / cam.camZoom;
		cam.camTargetY -= dy / cam.camZoom;

		const instVx = clamp(-dx / (dt * cam.camZoom), -2200, 2200);
		const instVy = clamp(-dy / (dt * cam.camZoom), -2200, 2200);
		cam.camVx = cam.camVx * 0.55 + instVx * 0.45;
		cam.camVy = cam.camVy * 0.55 + instVy * 0.45;
	}

	function handlePointerUp(e: PointerEvent): void {
		if (!activePointers.has(e.pointerId)) return;
		activePointers.delete(e.pointerId);

		const skyLayerEl = deps.getSkyLayerEl();
		try {
			if (skyLayerEl?.hasPointerCapture(e.pointerId)) {
				skyLayerEl.releasePointerCapture(e.pointerId);
			}
		} catch {
			// ignore
		}

		const cam = deps.getCam();

		if (activePointers.size === 1) {
			const [remId, remPos] = Array.from(activePointers.entries())[0];
			setPanState(true, false);
			isSkyPointerDown = true;
			suppressNextCardClick = true;
			skyPointerId = remId;
			panLastX = remPos.x;
			panLastY = remPos.y;
			panLastTs = performance.now();
			cam.camVx = 0;
			cam.camVy = 0;
			return;
		}

		if (activePointers.size === 0) {
			const wasPanning = isPanningSky || isPinching;
			isSkyPointerDown = false;
			setPanState(false, false);
			skyPointerId = -1;

			if (wasPanning) {
				if (performance.now() - panLastTs > 90) {
					cam.camVx = 0;
					cam.camVy = 0;
				}
				setTimeout(() => {
					suppressNextCardClick = false;
				}, 40);
			}
		}
	}

	return {
		consumeSuppressedClick(): boolean {
			if (!suppressNextCardClick) return false;
			suppressNextCardClick = false;
			return true;
		},
		handleWheel,
		handlePointerDown,
		handlePointerMove,
		handlePointerUp,
	};
}
