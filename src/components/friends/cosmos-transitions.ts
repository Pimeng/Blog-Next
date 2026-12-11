import { getCardScreenPos } from "./cosmos-physics";
import { clamp, posMod } from "./helpers";
import type {
	BlastCardOrigin,
	CameraRigState,
	DriftState,
	StarFriend,
} from "./types";
import { DRIFT_BASE_SCALE, DRIFT_CARD_W } from "./types";

export interface GridGatherSnap {
	cx: number;
	cy: number;
	w: number;
	rotZ: number;
	opacity: number;
}

export function createInitialCameraRig(): CameraRigState {
	return {
		camX: 0,
		camY: 0,
		camTargetX: 0,
		camTargetY: 0,
		camVelX: 0,
		camVelY: 0,
		camRigAx: 0,
		camRigAy: 0,
		camVx: 0,
		camVy: 0,
		camZoom: 1,
		camZoomTarget: 1,
		zoomAnchorX: 720,
		zoomAnchorY: 390,
		camFocusTarget: null,
	};
}

export function captureCosmosGridSnaps(params: {
	friends: readonly StarFriend[];
	driftStates: readonly DriftState[];
	cam: CameraRigState;
	worldW: number;
	worldH: number;
	stageW: number;
	stageH: number;
}): Map<number, GridGatherSnap> {
	const { friends, driftStates, cam, worldW, worldH, stageW, stageH } = params;
	const snaps = new Map<number, GridGatherSnap>();

	for (let i = 0; i < friends.length; i++) {
		const d = driftStates[i];
		if (!d) continue;
		const { sx, sy } = getCardScreenPos(
			d,
			cam.camX,
			cam.camY,
			cam.camZoom,
			worldW,
			worldH,
			stageW,
			stageH,
		);
		const renderedW =
			DRIFT_CARD_W *
			DRIFT_BASE_SCALE *
			d.depth *
			cam.camZoom *
			d.blastScaleRatio;
		const onOrNearScreen =
			sx >= -240 && sx <= stageW + 240 && sy >= -200 && sy <= stageH + 200;

		if (onOrNearScreen) {
			snaps.set(i, {
				cx: sx,
				cy: sy,
				w: renderedW,
				rotZ: d.renderTilt,
				opacity: clamp(d.baseOpacity, 0.72, 1),
			});
		} else {
			const ang = Math.atan2(sy - stageH / 2, sx - stageW / 2);
			snaps.set(i, {
				cx: stageW / 2 + Math.cos(ang) * (stageW * 0.62 + 190),
				cy: stageH / 2 + Math.sin(ang) * (stageH * 0.62 + 160),
				w: renderedW * 0.9,
				rotZ: d.renderTilt * 1.4,
				opacity: 0.45,
			});
		}
	}

	return snaps;
}

export function animateGridGather(params: {
	stageEl: HTMLDivElement;
	snaps: ReadonlyMap<number, GridGatherSnap>;
	stageH: number;
	isMobile: boolean;
}): Animation[] {
	const { stageEl, snaps, stageH, isMobile } = params;
	const stageRect = stageEl.getBoundingClientRect();
	const gridEls = Array.from(
		stageEl.querySelectorAll<HTMLElement>("[data-grid-card]"),
	);
	const anims: Animation[] = [];
	const vh = typeof window !== "undefined" ? window.innerHeight : stageH;

	gridEls.forEach((el, order) => {
		const idx = Number(el.dataset.gridCard);
		const snap = snaps.get(idx);
		if (!snap) return;

		const r = el.getBoundingClientRect();
		if (isMobile && (r.top > vh + 180 || r.bottom < -180)) return;
		const targetCx = r.left - stageRect.left + r.width / 2;
		const targetCy = r.top - stageRect.top + r.height / 2;
		const dx = snap.cx - targetCx;
		const dy = snap.cy - targetCy;
		const startScale = clamp(snap.w / Math.max(1, r.width), 0.35, 1.65);
		const dist = Math.hypot(dx, dy);
		const duration = Math.round(clamp(500 + dist * 0.16, 520, 700));
		const delay = Math.min(110, order * 9);

		anims.push(
			el.animate(
				[
					{
						transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${startScale.toFixed(4)}) rotate(${snap.rotZ.toFixed(2)}deg)`,
						opacity: snap.opacity,
					},
					{
						transform: "translate3d(0, 0, 0) scale(1) rotate(0deg)",
						opacity: 1,
					},
				],
				{
					duration,
					delay,
					easing: "cubic-bezier(0.16, 1, 0.3, 1)",
					fill: "backwards",
				},
			),
		);
	});

	return anims;
}

export function applyTntDetonationScatter(params: {
	stageEl: HTMLDivElement | undefined;
	driftStates: DriftState[];
	cam: CameraRigState;
	worldW: number;
	worldH: number;
	stageW: number;
	stageH: number;
	fxW: number;
	fxH: number;
}): BlastCardOrigin[] {
	const {
		stageEl,
		driftStates,
		cam,
		worldW,
		worldH,
		stageW,
		stageH,
		fxW,
		fxH,
	} = params;
	const gridRects = new Map<number, { cx: number; cy: number; w: number }>();
	const cardOrigins: BlastCardOrigin[] = [];

	const scrollYBefore = typeof window !== "undefined" ? window.scrollY : 0;
	const stageRect = stageEl?.getBoundingClientRect();
	const stageLeft = stageRect ? stageRect.left : 0;
	const stageTopAfterScroll = stageRect ? stageRect.top + scrollYBefore : 0;

	if (stageEl) {
		stageEl.querySelectorAll<HTMLElement>("[data-grid-card]").forEach((el) => {
			const r = el.getBoundingClientRect();
			if (r.bottom < -160 || r.top > fxH + 160) return;
			const cx = r.left + r.width / 2;
			const cy = r.top + r.height / 2;
			gridRects.set(Number(el.dataset.gridCard), {
				cx,
				cy,
				w: r.width,
			});
			cardOrigins.push({ x: cx, y: cy });
		});
	}

	if (typeof window !== "undefined" && scrollYBefore > 0) {
		window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
	}

	cam.camX = worldW / 2;
	cam.camY = worldH / 2;
	cam.camTargetX = cam.camX;
	cam.camTargetY = cam.camY;
	cam.camVelX = 0;
	cam.camVelY = 0;
	cam.camRigAx = 0;
	cam.camRigAy = 0;
	cam.camVx = 0;
	cam.camVy = 0;
	cam.camZoom = 1;
	cam.camZoomTarget = 1;
	cam.camFocusTarget = null;

	const epiX = fxW / 2;
	const epiY = fxH / 2;
	const blastDiameter = Math.max(420, Math.hypot(fxW, fxH) * 0.62);

	for (let i = 0; i < driftStates.length; i++) {
		const d = driftStates[i];
		const g = gridRects.get(i);
		d.nullX = 0;
		d.nullY = 0;
		d.nullVx = 0;
		d.nullVy = 0;
		d.tiltX = 0;
		d.tiltY = 0;
		if (g) {
			// Match exact visual viewport coordinates into stage-local cosmos coordinates (zero jump!)
			const localX = g.cx - stageLeft;
			const localY = g.cy - stageTopAfterScroll;
			d.x = posMod(cam.camX + (localX - stageW / 2), worldW);
			d.y = posMod(cam.camY + (localY - stageH / 2), worldH);

			const rx = g.cx - epiX;
			const ry = g.cy - epiY;
			const dist = Math.hypot(rx, ry);
			const baseAngle = dist < 36 ? i * 2.39996 + 0.4 : Math.atan2(ry, rx);
			const angle = baseAngle + (Math.random() - 0.5) * 0.34;
			// Vanilla Minecraft explosion entity knockback falloff: exposure = 1 - dist / (2 * radius)
			const exposure = clamp(1 - dist / blastDiameter, 0.16, 1);
			const knockback = exposure * exposure * 0.55 + exposure * 0.45;
			const blastSpeed = (320 + knockback * 580 + Math.random() * 120) / d.mass;
			d.vx = Math.cos(angle) * blastSpeed;
			d.vy = Math.sin(angle) * blastSpeed;
			d.blastVx = d.vx;
			d.blastVy = d.vy;
			// Shockwave 3D inertial recoil so cards visibly rock from the blast wave
			d.nullVx = Math.cos(angle) * (120 + knockback * 220);
			d.nullVy = Math.sin(angle) * (120 + knockback * 220);
			d.tiltY = clamp(Math.cos(angle) * (4 + knockback * 7), -11, 11);
			d.tiltX = clamp(-Math.sin(angle) * (3.5 + knockback * 5.5), -9, 9);
			d.blastSpin =
				(Math.random() < 0.5 ? -1 : 1) *
				(45 + knockback * 85 + Math.random() * 30);
			d.blastScaleRatio = clamp(
				g.w / Math.max(1, DRIFT_CARD_W * DRIFT_BASE_SCALE * d.depth),
				0.65,
				1.6,
			);
			d.heading = angle;
		} else {
			const ang = i * 2.39996;
			const ringR = 110 + (i % 5) * 38;
			d.x = posMod(cam.camX + Math.cos(ang) * ringR, worldW);
			d.y = posMod(cam.camY + Math.sin(ang) * ringR, worldH);
			const blastSpeed = (280 + (i % 4) * 70) / d.mass;
			d.vx = Math.cos(ang) * blastSpeed;
			d.vy = Math.sin(ang) * blastSpeed;
			d.blastVx = d.vx;
			d.blastVy = d.vy;
			d.blastSpin = (Math.random() - 0.5) * 60;
			d.blastScaleRatio = 1;
			d.heading = ang;
		}
		d.renderTilt = 0;
		d.resumeRamp = 1;
	}

	return cardOrigins;
}
