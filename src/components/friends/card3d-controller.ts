import { type Card3DStepState, computeFlickVelocity } from "./card3d-physics";
import { clamp } from "./helpers";
import type { CardAnchor, DragSample } from "./types";
import { DRIFT_BASE_SCALE } from "./types";

export function createInitialCard3DState(): Card3DStepState {
	return {
		pickedIndex: null,
		pickupPhase: "idle",
		animElapsed: 0,
		pickedCardW: 835,
		originX: 0,
		originY: 0,
		openCenterX: 720,
		openCenterY: 450,
		originScale: 0.3,
		originRotZ: 0,
		originOpacity: 1,
		flightDirY: 1,
		enterArcLift: 0,
		enterSpringP: 0,
		enterSpringV: 0,
		cardPosX: 720,
		cardPosY: 450,
		cardScale: 1,
		cardRotZ: 0,
		cardOpacity: 1,
		rotX: 0,
		rotY: 0,
		velX: 0,
		velY: 0,
		backdropAlpha: 0,
		closeStartPosX: 0,
		closeStartPosY: 0,
		closeStartScale: 1,
		closeStartRotZ: 0,
		closeStartOpacity: 1,
		closeStartRotX: 0,
		closeStartRotY: 0,
		closeTargetPosX: 0,
		closeTargetPosY: 0,
		closeTargetScale: DRIFT_BASE_SCALE,
		closeTargetRotZ: 0,
		closeTargetOpacity: 1,
		closeTargetRotY: 0,
		closeNeedsFlip: false,
		closeStartBackdrop: 1,
		closeArcLift: 0,
		closeBankDir: 1,
		closeSpringP: 0,
		closeSpringV: 0,
		isDragging: false,
		glareX: 48,
		glareY: 32,
		releaseElapsed: 0,
		pendingAutoLevel: false,
		autoLeveling: false,
		levelTargetY: 0,
	};
}

export function resetCard3DToIdle(card3d: Card3DStepState): void {
	card3d.pickedIndex = null;
	card3d.pickupPhase = "idle";
	card3d.backdropAlpha = 0;
	card3d.cardOpacity = 1;
	card3d.velX = 0;
	card3d.velY = 0;
}

export function startCardPickup(
	card3d: Card3DStepState,
	index: number,
	anchor: CardAnchor,
	vc: { cx: number; cy: number },
	prefersReducedMotion: boolean,
): void {
	card3d.openCenterX = Math.round(vc.cx);
	card3d.openCenterY = Math.round(vc.cy);
	card3d.originX = anchor.x;
	card3d.originY = anchor.y;
	card3d.originScale = anchor.scale;
	card3d.originRotZ = anchor.rotZ;
	card3d.originOpacity = anchor.opacity;
	card3d.flightDirY = card3d.originX >= card3d.openCenterX ? -1 : 1;
	const enterDist = Math.hypot(
		card3d.openCenterX - card3d.originX,
		card3d.openCenterY - card3d.originY,
	);
	card3d.enterArcLift = Math.min(22, Math.max(6, enterDist * 0.055));
	card3d.enterSpringP = 0;
	card3d.enterSpringV = 1.4;

	card3d.pickedIndex = index;
	card3d.isDragging = false;
	card3d.pendingAutoLevel = false;
	card3d.autoLeveling = false;
	card3d.releaseElapsed = 0;
	card3d.velX = 0;
	card3d.velY = 0;
	card3d.glareX = 48;
	card3d.glareY = 32;

	if (prefersReducedMotion) {
		card3d.cardPosX = card3d.openCenterX;
		card3d.cardPosY = card3d.openCenterY;
		card3d.cardScale = 1;
		card3d.cardRotZ = 0;
		card3d.cardOpacity = 1;
		card3d.rotX = 0;
		card3d.rotY = 0;
		card3d.backdropAlpha = 1;
		card3d.pickupPhase = "open";
		return;
	}

	card3d.cardPosX = card3d.originX;
	card3d.cardPosY = card3d.originY;
	card3d.cardScale = card3d.originScale;
	card3d.cardRotZ = card3d.originRotZ;
	card3d.cardOpacity = card3d.originOpacity;
	card3d.rotX = 0;
	card3d.rotY = 0;
	card3d.backdropAlpha = 0;
	card3d.animElapsed = 0;
	card3d.pickupPhase = "entering";
}

export function startCardRelease(
	card3d: Card3DStepState,
	dest: CardAnchor,
): { closeDuration: number; closeStartGlare: number } {
	card3d.velX = clamp(card3d.velX * 0.45, -240, 240);
	card3d.velY = clamp(card3d.velY * 0.45, -420, 420);

	card3d.closeTargetPosX = dest.x;
	card3d.closeTargetPosY = dest.y;
	card3d.closeTargetScale = dest.scale;
	card3d.closeTargetRotZ = dest.rotZ;
	card3d.closeTargetOpacity = dest.opacity;

	card3d.closeStartPosX = card3d.cardPosX;
	card3d.closeStartPosY = card3d.cardPosY;
	card3d.closeStartScale = card3d.cardScale;
	card3d.closeStartRotZ = card3d.cardRotZ;
	card3d.closeStartOpacity = card3d.cardOpacity;
	card3d.closeStartRotX = card3d.rotX;
	card3d.closeStartRotY = card3d.rotY;
	card3d.closeTargetRotY = Math.round(card3d.rotY / 360) * 360;
	card3d.closeNeedsFlip =
		Math.abs(card3d.closeTargetRotY - card3d.closeStartRotY) > 20;
	const closeDuration = card3d.closeNeedsFlip ? 0.48 : 0.4;
	card3d.closeStartBackdrop = card3d.backdropAlpha;
	const closeStartGlare =
		card3d.pickupPhase === "open" ? 1 : clamp(card3d.backdropAlpha, 0, 1);
	const travelDist = Math.hypot(
		card3d.closeTargetPosX - card3d.closeStartPosX,
		card3d.closeTargetPosY - card3d.closeStartPosY,
	);
	card3d.closeArcLift = Math.min(24, Math.max(8, travelDist * 0.06));
	card3d.closeBankDir =
		card3d.closeTargetPosX >= card3d.closeStartPosX ? 1 : -1;
	card3d.closeSpringP = 0;
	card3d.closeSpringV = 1.15;
	card3d.animElapsed = 0;
	card3d.pickupPhase = "closing";

	return { closeDuration, closeStartGlare };
}

export function openCardAtRest(
	card3d: Card3DStepState,
	index: number,
	anchor: CardAnchor,
	vc: { cx: number; cy: number },
): void {
	card3d.openCenterX = Math.round(vc.cx);
	card3d.openCenterY = Math.round(vc.cy);
	card3d.originX = anchor.x;
	card3d.originY = anchor.y;
	card3d.originScale = anchor.scale;
	card3d.originRotZ = anchor.rotZ;
	card3d.originOpacity = anchor.opacity;
	card3d.pickedIndex = index;
	card3d.isDragging = false;
	card3d.pendingAutoLevel = false;
	card3d.autoLeveling = false;
	card3d.releaseElapsed = 0;
	card3d.velX = 0;
	card3d.velY = 0;
	card3d.glareX = 48;
	card3d.glareY = 32;
	card3d.cardPosX = card3d.openCenterX;
	card3d.cardPosY = card3d.openCenterY;
	card3d.cardScale = 1;
	card3d.cardRotZ = 0;
	card3d.cardOpacity = 1;
	card3d.rotX = 0;
	card3d.rotY = 0;
	card3d.backdropAlpha = 1;
	card3d.pickupPhase = "open";
}

export interface Card3DPointerHandlers {
	handleCardPointerDown: (e: PointerEvent) => void;
	handleBackdropPointerMove: (e: PointerEvent) => void;
	handleCardPointerMove: (e: PointerEvent) => void;
	handleCardPointerUp: (e: PointerEvent) => void;
}

export function createCard3DPointerHandlers(deps: {
	getCard3D: () => Card3DStepState;
	getPickedCardH: () => number;
	getBackdropEl: () => HTMLDivElement | undefined;
	onMutated: () => void;
}): Card3DPointerHandlers {
	let lastPointerX = 0;
	let lastPointerY = 0;
	let lastPointerTs = 0;
	let dragSamples: DragSample[] = [];

	function updateGlare(clientX: number, clientY: number): void {
		const card3d = deps.getCard3D();
		const bRect = deps.getBackdropEl()?.getBoundingClientRect();
		const baseLeft = bRect ? bRect.left : 0;
		const baseTop = bRect ? bRect.top : 0;
		const cardLeft = baseLeft + card3d.cardPosX - card3d.pickedCardW / 2;
		const cardTop = baseTop + card3d.cardPosY - deps.getPickedCardH() / 2;
		const rawX =
			((clientX - cardLeft) / Math.max(1, card3d.pickedCardW)) * 100;
		const rawY = ((clientY - cardTop) / Math.max(1, deps.getPickedCardH())) * 100;
		card3d.glareX = clamp(rawX, -35, 135);
		card3d.glareY = clamp(rawY, -35, 135);
		deps.onMutated();
	}

	function handleCardPointerDown(e: PointerEvent): void {
		const target = e.target as HTMLElement | null;
		if (target?.closest("a")) return;
		const card3d = deps.getCard3D();
		if (card3d.pickupPhase === "closing") return;

		if (card3d.pickupPhase === "entering") {
			card3d.cardPosX = card3d.openCenterX;
			card3d.cardPosY = card3d.openCenterY;
			card3d.cardScale = 1;
			card3d.cardRotZ = 0;
			card3d.cardOpacity = 1;
			card3d.backdropAlpha = 1;
			card3d.pickupPhase = "open";
		}

		card3d.isDragging = true;
		card3d.pendingAutoLevel = false;
		card3d.autoLeveling = false;
		card3d.releaseElapsed = 0;
		card3d.velX = 0;
		card3d.velY = 0;
		deps.onMutated();
		dragSamples = [];
		lastPointerX = e.clientX;
		lastPointerY = e.clientY;
		lastPointerTs = performance.now();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}

	function handleBackdropPointerMove(e: PointerEvent): void {
		const card3d = deps.getCard3D();
		if (card3d.pickupPhase !== "open" || card3d.isDragging) return;
		if (Math.abs(card3d.velX) > 25 || Math.abs(card3d.velY) > 25) return;
		updateGlare(e.clientX, e.clientY);
	}

	function handleCardPointerMove(e: PointerEvent): void {
		updateGlare(e.clientX, e.clientY);
		const card3d = deps.getCard3D();
		if (!card3d.isDragging) return;

		const now = performance.now();
		const dt = Math.max(0.004, Math.min(0.05, (now - lastPointerTs) / 1000));
		lastPointerTs = now;

		const dx = e.clientX - lastPointerX;
		const dy = e.clientY - lastPointerY;
		lastPointerX = e.clientX;
		lastPointerY = e.clientY;

		const speedPx = Math.hypot(dx, dy) / dt;
		const accelGain =
			1 + Math.min(0.48, Math.pow(speedPx / 1100, 1.15) * 0.28);

		const deltaY = dx * 0.36 * accelGain;
		const deltaX = -dy * 0.28 * Math.min(1.3, accelGain);
		card3d.rotY += deltaY;
		card3d.rotX = clamp(card3d.rotX + deltaX, -75, 75);
		deps.onMutated();

		dragSamples.push({
			t: now,
			vy: clamp(deltaY / dt, -1100, 1100),
			vx: clamp(deltaX / dt, -480, 480),
			speedPx,
		});
		const cutoff = now - 90;
		while (dragSamples.length > 0 && dragSamples[0].t < cutoff) {
			dragSamples.shift();
		}
	}

	function handleCardPointerUp(e: PointerEvent): void {
		const card3d = deps.getCard3D();
		if (!card3d.isDragging) return;
		card3d.isDragging = false;
		const { velX, velY } = computeFlickVelocity(dragSamples, performance.now());
		dragSamples = [];
		card3d.velX = velX;
		card3d.velY = velY;
		card3d.releaseElapsed = 0;
		card3d.pendingAutoLevel = true;
		card3d.autoLeveling = false;
		deps.onMutated();
		try {
			(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
		} catch {
			// ignore
		}
	}

	return {
		handleCardPointerDown,
		handleBackdropPointerMove,
		handleCardPointerMove,
		handleCardPointerUp,
	};
}
