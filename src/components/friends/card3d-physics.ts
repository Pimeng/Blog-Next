import { getCardScreenPos } from "./cosmos-physics";
import { clamp } from "./helpers";
import type {
	CardAnchor,
	DragSample,
	DriftState,
	PickupPhase,
	StarFriend,
} from "./types";
import {
	AUTO_LEVEL_DELAY,
	CARD_ASPECT,
	DRIFT_BASE_SCALE,
	DRIFT_CARD_W,
} from "./types";

export function computePickedDimensions(): { width: number; height: number } {
	if (typeof document === "undefined") return { width: 835, height: 503 };
	const vw = document.documentElement.clientWidth || window.innerWidth;
	const vh = document.documentElement.clientHeight || window.innerHeight;
	// Keep even integer dimensions so cardPosX - pickedCardW/2 lands on exact integer pixels
	const width =
		Math.round(
			Math.min(vw * 0.92, Math.max(600, vw * 0.58), vh * 0.7 * CARD_ASPECT) / 2,
		) * 2;
	const height = Math.round(width / CARD_ASPECT / 2) * 2;
	return { width, height };
}

export function getViewportCenterForBackdrop(
	backdropEl?: HTMLDivElement | null,
): { cx: number; cy: number } {
	if (backdropEl) {
		const b = backdropEl.getBoundingClientRect();
		return { cx: b.width / 2, cy: b.height / 2 };
	}
	if (typeof document !== "undefined") {
		return {
			cx: document.documentElement.clientWidth / 2,
			cy: document.documentElement.clientHeight / 2,
		};
	}
	return { cx: 720, cy: 450 };
}

export function computeCardAnchor(params: {
	index: number;
	forReturn: boolean;
	sourceEl?: HTMLElement | null;
	backdropEl?: HTMLDivElement | null;
	stageEl?: HTMLDivElement | null;
	viewMode: "cosmos" | "grid";
	driftStates: readonly DriftState[];
	friends: readonly StarFriend[];
	selectedTag: string;
	hoveredIndex: number | null;
	pickedCardW: number;
	camX: number;
	camY: number;
	camZoom: number;
	worldW: number;
	worldH: number;
	stageW: number;
	stageH: number;
}): CardAnchor {
	const {
		index,
		forReturn,
		sourceEl,
		backdropEl,
		stageEl,
		viewMode,
		driftStates,
		friends,
		selectedTag,
		hoveredIndex,
		pickedCardW,
	} = params;
	const bRect = backdropEl?.getBoundingClientRect();
	const baseLeft = bRect ? bRect.left : 0;
	const baseTop = bRect ? bRect.top : 0;

	if (viewMode === "cosmos" && driftStates[index] && stageEl) {
		const d = driftStates[index];
		const matched =
			selectedTag === "all" || Boolean(friends[index]?.tags?.includes(selectedTag));
		const { sx, sy, seamFade } = getCardScreenPos(
			d,
			params.camX,
			params.camY,
			params.camZoom,
			params.worldW,
			params.worldH,
			params.stageW,
			params.stageH,
		);
		const baseOp = !matched
			? 0.1
			: forReturn
				? d.baseOpacity
				: hoveredIndex === index
					? 1
					: d.baseOpacity;

		const cardEl =
			sourceEl ||
			(stageEl.querySelector(`[data-drift-card="${index}"]`) as HTMLElement | null);
		const mappedScale =
			(DRIFT_CARD_W * DRIFT_BASE_SCALE * d.depth * params.camZoom) / pickedCardW;
		if (cardEl && cardEl.style.transform) {
			const rect = cardEl.getBoundingClientRect();
			return {
				x: rect.left + rect.width / 2 - baseLeft,
				y: rect.top + rect.height / 2 - baseTop,
				scale: mappedScale,
				rotZ: d.renderTilt,
				opacity: baseOp * seamFade,
			};
		}

		const stageRect = stageEl.getBoundingClientRect();
		return {
			x: stageRect.left + sx - baseLeft,
			y: stageRect.top + sy - baseTop,
			scale: mappedScale,
			rotZ: d.renderTilt,
			opacity: baseOp * seamFade,
		};
	}

	const el =
		sourceEl ||
		(stageEl?.querySelector(`[data-grid-card="${index}"]`) as HTMLElement | null);
	if (el) {
		const rect = el.getBoundingClientRect();
		return {
			x: rect.left + rect.width / 2 - baseLeft,
			y: rect.top + rect.height / 2 - baseTop,
			scale: clamp(rect.width / pickedCardW, 0.15, 1.2),
			rotZ: 0,
			opacity: 1,
		};
	}

	const vc = getViewportCenterForBackdrop(backdropEl);
	return {
		x: vc.cx,
		y: vc.cy + 40,
		scale: (DRIFT_CARD_W * DRIFT_BASE_SCALE) / pickedCardW,
		rotZ: 0,
		opacity: 1,
	};
}

/** Compute recency-weighted release velocity + flick boost from trailing ~95ms samples. */
export function computeFlickVelocity(
	dragSamples: readonly DragSample[],
	now: number,
): { velX: number; velY: number } {
	const recent = dragSamples.filter((s) => now - s.t <= 95);
	if (recent.length === 0) return { velX: 0, velY: 0 };

	let wSum = 0;
	let vySum = 0;
	let vxSum = 0;
	let peakSpeedPx = 0;
	for (let i = 0; i < recent.length; i++) {
		const s = recent[i];
		const w = 1 - Math.min(0.85, (now - s.t) / 110);
		wSum += w;
		vySum += s.vy * w;
		vxSum += s.vx * w;
		if (s.speedPx > peakSpeedPx) peakSpeedPx = s.speedPx;
	}
	const avgVy = wSum > 0 ? vySum / wSum : 0;
	const avgVx = wSum > 0 ? vxSum / wSum : 0;
	const flickBoost =
		1 + Math.min(0.18, Math.max(0, (peakSpeedPx - 650) / 1800) * 0.18);
	return {
		velY: clamp(avgVy * flickBoost, -1150, 1150),
		velX: clamp(avgVx, -420, 420),
	};
}

export interface Card3DStepState {
	pickedIndex: number | null;
	pickupPhase: PickupPhase;
	animElapsed: number;
	pickedCardW: number;
	originX: number;
	originY: number;
	openCenterX: number;
	openCenterY: number;
	originScale: number;
	originRotZ: number;
	originOpacity: number;
	flightDirY: number;
	enterArcLift: number;
	enterSpringP: number;
	enterSpringV: number;
	cardPosX: number;
	cardPosY: number;
	cardScale: number;
	cardRotZ: number;
	cardOpacity: number;
	rotX: number;
	rotY: number;
	velX: number;
	velY: number;
	backdropAlpha: number;
	closeStartPosX: number;
	closeStartPosY: number;
	closeStartScale: number;
	closeStartRotZ: number;
	closeStartOpacity: number;
	closeStartRotX: number;
	closeStartRotY: number;
	closeTargetPosX: number;
	closeTargetPosY: number;
	closeTargetScale: number;
	closeTargetRotZ: number;
	closeTargetOpacity: number;
	closeTargetRotY: number;
	closeNeedsFlip: boolean;
	closeStartBackdrop: number;
	closeArcLift: number;
	closeBankDir: number;
	closeSpringP: number;
	closeSpringV: number;
	isDragging: boolean;
	glareX: number;
	glareY: number;
	releaseElapsed: number;
	pendingAutoLevel: boolean;
	autoLeveling: boolean;
	levelTargetY: number;
}

/** Advance picked 3D card entering/closing FLIP spring, spin inertia, and auto-leveling. */
export function stepCard3DPhysics(s: Card3DStepState, dt: number): void {
	if (s.pickedIndex === null) return;

	if (s.pickupPhase === "entering") {
		s.animElapsed += dt;
		const omega = 13.4;
		const zeta = 0.97;
		const springAcc =
			omega * omega * (1 - s.enterSpringP) - 2 * zeta * omega * s.enterSpringV;
		s.enterSpringV += springAcc * dt;
		s.enterSpringP += s.enterSpringV * dt;
		const p = clamp(s.enterSpringP, 0, 1);

		const arcP = Math.sin(p * Math.PI);
		s.cardPosX = s.originX + (s.openCenterX - s.originX) * p;
		s.cardPosY = s.originY + (s.openCenterY - s.originY) * p - arcP * s.enterArcLift;
		s.cardScale = s.originScale * Math.pow(1 / Math.max(0.05, s.originScale), p);
		s.cardRotZ = s.originRotZ * (1 - p);
		s.cardOpacity = s.originOpacity + (1 - s.originOpacity) * Math.min(1, p * 1.8);
		s.backdropAlpha = clamp(p * 1.06, 0, 1);

		const speedFactor = clamp(s.enterSpringV / 5.2, 0, 1);
		const targetPitch = speedFactor * 9.5;
		const targetYaw = speedFactor * 11 * s.flightDirY;
		const ax = 185 * (targetPitch - s.rotX) - 27 * s.velX;
		const ay = 185 * (targetYaw - s.rotY) - 27 * s.velY;
		s.velX += ax * dt;
		s.velY += ay * dt;
		s.rotX += s.velX * dt;
		s.rotY += s.velY * dt;

		const distLeft = Math.hypot(s.openCenterX - s.cardPosX, s.openCenterY - s.cardPosY);
		const scalePxLeft = Math.abs(1 - s.cardScale) * s.pickedCardW;
		const rotLeft = Math.abs(s.rotX) + Math.abs(s.rotY);
		if (
			(scalePxLeft < 0.3 && distLeft < 0.3 && rotLeft < 0.2) ||
			s.animElapsed >= 0.74
		) {
			s.cardPosX = s.openCenterX;
			s.cardPosY = s.openCenterY;
			s.cardScale = 1;
			s.cardRotZ = 0;
			s.cardOpacity = 1;
			s.rotX = 0;
			s.rotY = 0;
			s.velX = 0;
			s.velY = 0;
			s.backdropAlpha = 1;
			s.pickupPhase = "open";
		}
	} else if (s.pickupPhase === "closing") {
		s.animElapsed += dt;
		const omega = s.closeNeedsFlip ? 11.4 : 13.0;
		const zeta = 0.97;
		const springAcc =
			omega * omega * (1 - s.closeSpringP) - 2 * zeta * omega * s.closeSpringV;
		s.closeSpringV += springAcc * dt;
		s.closeSpringP += s.closeSpringV * dt;
		const p = clamp(s.closeSpringP, 0, 1);

		const arcP = Math.sin(p * Math.PI);
		s.cardPosX = s.closeStartPosX + (s.closeTargetPosX - s.closeStartPosX) * p;
		s.cardPosY =
			s.closeStartPosY + (s.closeTargetPosY - s.closeStartPosY) * p - arcP * s.closeArcLift;
		s.cardScale =
			s.closeStartScale *
			Math.pow(
				Math.max(0.05, s.closeTargetScale) / Math.max(0.05, s.closeStartScale),
				p,
			);
		s.cardRotZ = s.closeStartRotZ + (s.closeTargetRotZ - s.closeStartRotZ) * p;
		s.cardOpacity =
			s.closeStartOpacity + (s.closeTargetOpacity - s.closeStartOpacity) * p;
		s.backdropAlpha = s.closeStartBackdrop * Math.pow(Math.max(0, 1 - p), 1.35);

		const speedFactor = clamp(s.closeSpringV / 4.8, 0, 1);
		if (s.closeNeedsFlip) {
			const flipSpan = Math.max(1, Math.abs(s.closeTargetRotY - s.closeStartRotY));
			const flipProg = clamp(
				1 - Math.abs(s.closeTargetRotY - s.rotY) / flipSpan,
				0,
				1,
			);
			const targetPitch = Math.sin(flipProg * Math.PI) * 11;
			const ay = 145 * (s.closeTargetRotY - s.rotY) - 23.0 * s.velY;
			const ax = 160 * (targetPitch - s.rotX) - 24.5 * s.velX;
			s.velY += ay * dt;
			s.velX += ax * dt;
			s.rotY += s.velY * dt;
			s.rotX += s.velX * dt;
		} else {
			const targetPitch = -speedFactor * 9.5;
			const targetYaw = s.closeTargetRotY + speedFactor * 10.5 * s.closeBankDir;
			const ax = 180 * (targetPitch - s.rotX) - 26.5 * s.velX;
			const ay = 180 * (targetYaw - s.rotY) - 26.5 * s.velY;
			s.velX += ax * dt;
			s.velY += ay * dt;
			s.rotX += s.velX * dt;
			s.rotY += s.velY * dt;
		}

		const distLeft = Math.hypot(
			s.closeTargetPosX - s.cardPosX,
			s.closeTargetPosY - s.cardPosY,
		);
		const scalePxLeft = Math.abs(s.closeTargetScale - s.cardScale) * s.pickedCardW;
		const rotLeft = Math.abs(s.rotX) + Math.abs(s.closeTargetRotY - s.rotY);
		if (
			(scalePxLeft < 0.3 && distLeft < 0.35 && rotLeft < 0.3) ||
			s.animElapsed >= 0.76
		) {
			s.pickedIndex = null;
			s.pickupPhase = "idle";
			s.backdropAlpha = 0;
			s.cardOpacity = 1;
			s.velX = 0;
			s.velY = 0;
		}
	} else if (s.pickupPhase === "open" && !s.isDragging) {
		if (s.autoLeveling) {
			const stiffness = 82;
			const damping = 16.5;

			const ax = -stiffness * s.rotX - damping * s.velX;
			const ay = stiffness * (s.levelTargetY - s.rotY) - damping * s.velY;

			s.velX += ax * dt;
			s.velY += ay * dt;
			s.rotX += s.velX * dt;
			s.rotY += s.velY * dt;

			if (
				Math.abs(s.rotX) < 0.05 &&
				Math.abs(s.levelTargetY - s.rotY) < 0.05 &&
				Math.abs(s.velX) < 0.4 &&
				Math.abs(s.velY) < 0.4
			) {
				s.rotX = 0;
				s.rotY = s.levelTargetY;
				s.velX = 0;
				s.velY = 0;
				s.autoLeveling = false;
			}
		} else {
			if (Math.abs(s.velX) > 0.5 || Math.abs(s.velY) > 0.5) {
				s.rotY += s.velY * dt;
				s.rotX = clamp(s.rotX + s.velX * dt, -75, 75);

				const speedNorm = Math.min(1, Math.abs(s.velY) / 950);
				const dragY = 4.0 - speedNorm * 0.9;
				s.velY *= Math.exp(-dt * dragY);
				s.velX *= Math.exp(-dt * 4.8);

				s.glareX = 50 + Math.sin((s.rotY * Math.PI) / 180) * 42;
				s.glareY = 44 - Math.sin((s.rotX * Math.PI) / 180) * 30;
			} else {
				s.velX = 0;
				s.velY = 0;
			}

			if (s.pendingAutoLevel) {
				if (Math.abs(s.velY) <= 115 && Math.abs(s.velX) <= 115) {
					s.releaseElapsed += dt;
					if (s.releaseElapsed >= AUTO_LEVEL_DELAY) {
						s.pendingAutoLevel = false;
						s.autoLeveling = true;
						s.levelTargetY = Math.round(s.rotY / 180) * 180;
					}
				} else {
					s.releaseElapsed = 0;
				}
			}
		}
	}
}
