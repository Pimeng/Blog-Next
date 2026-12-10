import { clamp, getFriendAccent, mulberry32, posMod, wrapDelta } from "./helpers";
import type { CameraRigState, DriftState, StarFriend } from "./types";
import { DRIFT_BASE_SCALE, DRIFT_CARD_H, DRIFT_CARD_W, MAX_ZOOM, MIN_ZOOM } from "./types";

export function getCardScreenPos(
	d: DriftState,
	camX: number,
	camY: number,
	camZoom: number,
	worldW: number,
	worldH: number,
	stageW: number,
	stageH: number,
): { sx: number; sy: number; seamFade: number } {
	const dx = wrapDelta(d.x - camX, worldW);
	const dy = wrapDelta(d.y - camY, worldH);
	const marginX = Math.max(0, worldW / 2 - Math.abs(dx));
	const marginY = Math.max(0, worldH / 2 - Math.abs(dy));
	const seamFade = Math.min(1, marginX / 48, marginY / 48);
	return {
		sx: stageW / 2 + dx * camZoom,
		sy: stageH / 2 + dy * camZoom,
		seamFade,
	};
}

export function applyZoomAtPointToCamera(
	cam: CameraRigState,
	newZoom: number,
	anchorX: number,
	anchorY: number,
	stageW: number,
	stageH: number,
): void {
	const clamped = clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
	if (Math.abs(clamped - cam.camZoom) < 0.00001) return;
	const oldZ = cam.camZoom;
	const ox = anchorX - stageW / 2;
	const oy = anchorY - stageH / 2;
	// Keep the world point directly under (anchorX, anchorY) fixed on screen
	const shiftX = ox / oldZ - ox / clamped;
	const shiftY = oy / oldZ - oy / clamped;
	cam.camX += shiftX;
	cam.camY += shiftY;
	cam.camTargetX += shiftX;
	cam.camTargetY += shiftY;
	cam.camZoom = clamped;
}

/** Initialize toroidal world size, camera origin, and separated friend drift bodies. */
export function initDriftWorld(
	friends: readonly StarFriend[],
	w: number,
	h: number,
): { worldW: number; worldH: number; cam: CameraRigState; driftStates: DriftState[] } {
	const rand = mulberry32(20260721 + friends.length * 131);

	// Evenly spaced 2D toroidal cosmos with comfortable breathing room per card
	const targetArea = Math.max(w * h * 1.42, friends.length * 108000);
	const aspect = Math.max(1.35, w / Math.max(1, h));
	const worldW = Math.max(w * 1.24, Math.sqrt(targetArea * aspect));
	const worldH = Math.max(h * 1.24, targetArea / worldW);

	const cam: CameraRigState = {
		camX: worldW / 2,
		camY: worldH / 2,
		camTargetX: worldW / 2,
		camTargetY: worldH / 2,
		camVelX: 0,
		camVelY: 0,
		camRigAx: 0,
		camRigAy: 0,
		camVx: 0,
		camVy: 0,
		camZoom: 1,
		camZoomTarget: 1,
		zoomAnchorX: w / 2,
		zoomAnchorY: h / 2,
		camFocusTarget: null,
	};

	const count = friends.length;
	const cols = Math.max(1, Math.round(Math.sqrt(count * (worldW / Math.max(1, worldH)) * 0.85)));
	const rows = Math.max(1, Math.ceil(count / cols));
	const cellW = worldW / cols;
	const cellH = worldH / rows;

	// Build staggered brick-like toroidal grid slots, then shuffle deterministically
	const totalSlots = cols * rows;
	const slotOrder = Array.from({ length: totalSlots }, (_, idx) => idx);
	for (let i = slotOrder.length - 1; i > 0; i--) {
		const j = Math.floor(rand() * (i + 1));
		const tmp = slotOrder[i];
		slotOrder[i] = slotOrder[j];
		slotOrder[j] = tmp;
	}

	const placed: Array<{ x: number; y: number; depth: number }> = [];
	const depths: number[] = [];

	for (let i = 0; i < count; i++) {
		const slot = slotOrder[i % totalSlots];
		const col = slot % cols;
		const row = Math.floor(slot / cols);
		const rowStagger = (row % 2) * 0.38 * cellW;
		const jitterX = (rand() - 0.5) * cellW * 0.46;
		const jitterY = (rand() - 0.5) * cellH * 0.46;
		const px = posMod((col + 0.5) * cellW + rowStagger + jitterX, worldW);
		const py = posMod((row + 0.5) * cellH + jitterY, worldH);
		const depth = 0.8 + rand() * 0.26;
		depths.push(depth);
		placed.push({ x: px, y: py, depth });
	}

	// Run toroidal elliptical relaxation so no cards start clumped or overlapping
	for (let iter = 0; iter < 14; iter++) {
		for (let i = 0; i < count; i++) {
			const a = placed[i];
			let pushX = 0;
			let pushY = 0;
			for (let j = 0; j < count; j++) {
				if (i === j) continue;
				const b = placed[j];
				const dx = wrapDelta(a.x - b.x, worldW);
				const dy = wrapDelta(a.y - b.y, worldH);
				const avgDepth = (a.depth + b.depth) * 0.5;
				const sepX = 335 * avgDepth;
				const sepY = 195 * avgDepth;
				const nx = dx / sepX;
				const ny = dy / sepY;
				const d2 = nx * nx + ny * ny;
				if (d2 > 0.0001 && d2 < 1) {
					const dist = Math.sqrt(d2);
					const overlap = (1 - dist) * 0.32;
					pushX += (nx / dist) * sepX * overlap;
					pushY += (ny / dist) * sepY * overlap;
				}
			}
			a.x = posMod(a.x + clamp(pushX, -85, 85), worldW);
			a.y = posMod(a.y + clamp(pushY, -55, 55), worldH);
		}
	}

	const driftStates: DriftState[] = friends.map((friend, i) => {
		const { x: px, y: py } = placed[i];
		const depth = depths[i];
		const baseOpacity = 0.87 + ((depth - 0.8) / 0.26) * 0.13;
		const heading = rand() * Math.PI * 2;
		const speed = (10 + rand() * 14) * depth;
		const mass = clamp(1.36 - depth * 0.42 + (rand() - 0.5) * 0.16, 0.76, 1.28);
		const tilt = (rand() - 0.5) * 16;
		const tiltPhase = rand() * Math.PI * 2;
		const accentObj = getFriendAccent(friend, i);

		return {
			x: px,
			y: py,
			vx: Math.cos(heading) * speed,
			vy: Math.sin(heading) * speed,
			mass,
			nullX: 0,
			nullY: 0,
			nullVx: 0,
			nullVy: 0,
			tiltX: 0,
			tiltY: 0,
			heading,
			speed,
			wanderFreq: 0.16 + rand() * 0.24,
			wanderPhase: rand() * Math.PI * 2,
			tiltPhase,
			baseTilt: tilt,
			depth,
			baseOpacity,
			zOrder: Math.round(depth * 10),
			driftTime: 0,
			resumeRamp: 0,
			renderTilt: tilt + Math.sin(tiltPhase) * 2.1,
			blastVx: 0,
			blastVy: 0,
			blastSpin: 0,
			blastScaleRatio: 1,
			accent: accentObj.main,
			accentSoft: accentObj.soft,
		};
	});

	return { worldW, worldH, cam, driftStates };
}

export interface TagRecallResult {
	recalledAny: boolean;
	focusIdx: number | null;
	focusTarget: { x: number; y: number; cardIndex?: number } | null;
}

/** Partition matching cards into in-view / out-of-view and compute non-overlapping recall slots. */
export function computeTagRecallLayout(params: {
	friends: readonly StarFriend[];
	driftStates: DriftState[];
	tagRecallTargets: Map<number, { tx: number; ty: number }>;
	tag: string;
	isSameTag: boolean;
	lastTagFocusIdx: number | null;
	camX: number;
	camY: number;
	camZoom: number;
	stageW: number;
	stageH: number;
	worldW: number;
	worldH: number;
	isMobile: boolean;
	prefersReducedMotion: boolean;
	bringCardToFront: (idx: number) => void;
}): TagRecallResult {
	const {
		friends,
		driftStates,
		tagRecallTargets,
		tag,
		camX,
		camY,
		camZoom,
		stageW,
		stageH,
		worldW,
		worldH,
	} = params;

	const matching = friends
		.map((f, idx) => (f.tags?.includes(tag) ? idx : -1))
		.filter((idx) => idx >= 0);
	if (matching.length === 0) {
		return { recalledAny: false, focusIdx: params.lastTagFocusIdx, focusTarget: null };
	}

	for (const idx of matching) {
		params.bringCardToFront(idx);
	}

	const safeZoom = Math.max(camZoom, 0.5);
	const cardHalfW = (DRIFT_CARD_W * camZoom) / 2;
	const cardHalfH = (DRIFT_CARD_H * camZoom) / 2;
	const topSafe = params.isMobile ? 150 : 128;
	const bottomSafe = 44;
	const sideSafe = 24;

	const inView: number[] = [];
	const outOfView: number[] = [];
	for (const idx of matching) {
		const d = driftStates[idx];
		if (!d) continue;
		const { sx, sy } = getCardScreenPos(
			d,
			camX,
			camY,
			camZoom,
			worldW,
			worldH,
			stageW,
			stageH,
		);
		if (
			sx > cardHalfW + sideSafe &&
			sx < stageW - cardHalfW - sideSafe &&
			sy > topSafe + cardHalfH &&
			sy < stageH - cardHalfH - bottomSafe
		) {
			inView.push(idx);
		} else {
			outOfView.push(idx);
		}
	}

	if (outOfView.length > 0 && !params.prefersReducedMotion) {
		const centerX = camX;
		const centerY = camY + ((topSafe - bottomSafe) * 0.5) / safeZoom;
		const maxOffX = Math.max(120, (stageW / 2 - cardHalfW - sideSafe - 12) / safeZoom);
		const maxOffY = Math.max(
			90,
			((stageH - topSafe - bottomSafe) / 2 - cardHalfH - 12) / safeZoom,
		);

		const sepX = DRIFT_CARD_W + 42;
		const sepY = DRIFT_CARD_H + 34;

		const occupied = inView.map((idx) => {
			const d = driftStates[idx];
			return {
				ox: wrapDelta(d.x - centerX, worldW),
				oy: wrapDelta(d.y - centerY, worldH),
			};
		});

		outOfView.sort((a, b) => {
			const da = driftStates[a];
			const db = driftStates[b];
			const distA =
				wrapDelta(da.x - centerX, worldW) ** 2 +
				wrapDelta(da.y - centerY, worldH) ** 2;
			const distB =
				wrapDelta(db.x - centerX, worldW) ** 2 +
				wrapDelta(db.y - centerY, worldH) ** 2;
			return distA - distB;
		});

		const goldenAngle = 2.39996323;
		const edgeRadiusX = (stageW / 2 + cardHalfW + 60) / safeZoom;
		const edgeRadiusY = (stageH / 2 + cardHalfH + 60) / safeZoom;

		outOfView.forEach((idx, k) => {
			const d = driftStates[idx];
			let bestOx = 0;
			let bestOy = 0;

			if (occupied.length === 0) {
				bestOx = (Math.random() - 0.5) * Math.min(48, maxOffX * 0.3);
				bestOy = (Math.random() - 0.5) * Math.min(32, maxOffY * 0.3);
			} else {
				let foundCleanSlot = false;
				let bestScore = -Infinity;

				const rings = [1.0, 1.45, 1.9, 2.35];
				for (const ringScale of rings) {
					const limX = maxOffX * ringScale;
					const limY = maxOffY * ringScale;
					const candidates = 48;

					for (let c = 0; c < candidates; c++) {
						const frac = (c + 0.5) / candidates;
						const r =
							ringScale === 1.0 ? Math.sqrt(frac) : 0.72 + 0.28 * Math.sqrt(frac);
						const theta = (c + k * 7) * goldenAngle;
						const ox = Math.cos(theta) * limX * r;
						const oy = Math.sin(theta) * limY * r;

						let minNormDist = Infinity;
						for (const o of occupied) {
							const nd = Math.hypot((ox - o.ox) / sepX, (oy - o.oy) / sepY);
							if (nd < minNormDist) minNormDist = nd;
						}

						const centerBias = 1 - r * ringScale * 0.14;
						const score = Math.min(minNormDist, 1.25) + centerBias * 0.25;
						if (minNormDist >= 1.0) {
							if (!foundCleanSlot || score > bestScore) {
								foundCleanSlot = true;
								bestScore = score;
								bestOx = ox;
								bestOy = oy;
							}
						} else if (!foundCleanSlot && score > bestScore) {
							bestScore = score;
							bestOx = ox;
							bestOy = oy;
						}
					}

					if (foundCleanSlot) break;
				}
			}

			occupied.push({ ox: bestOx, oy: bestOy });
			const tx = posMod(centerX + bestOx, worldW);
			const ty = posMod(centerY + bestOy, worldH);

			// Stage very distant cards just outside the viewport edge so glide speed stays calm
			const curDx = wrapDelta(d.x - centerX, worldW);
			const curDy = wrapDelta(d.y - centerY, worldH);
			const normEdge = Math.hypot(curDx / edgeRadiusX, curDy / edgeRadiusY);
			if (normEdge > 1.35) {
				const angle = Math.atan2(curDy, curDx);
				d.x = posMod(centerX + Math.cos(angle) * edgeRadiusX * 1.12, worldW);
				d.y = posMod(centerY + Math.sin(angle) * edgeRadiusY * 1.12, worldH);
				d.vx = 0;
				d.vy = 0;
				d.nullX = 0;
				d.nullY = 0;
				d.nullVx = 0;
				d.nullVy = 0;
			}

			d.blastVx = 0;
			d.blastVy = 0;
			tagRecallTargets.set(idx, { tx, ty });
		});

		return { recalledAny: true, focusIdx: outOfView[0], focusTarget: null };
	}

	if (params.isSameTag && matching.length > 1) {
		const curPos =
			params.lastTagFocusIdx !== null ? matching.indexOf(params.lastTagFocusIdx) : -1;
		const bestIdx = matching[(curPos + 1) % matching.length];
		const target = driftStates[bestIdx];
		if (target) {
			const hudOffsetY = (stageH * 0.04) / safeZoom;
			return {
				recalledAny: false,
				focusIdx: bestIdx,
				focusTarget: {
					x: camX + wrapDelta(target.x - camX, worldW),
					y: camY + wrapDelta(target.y - camY, worldH) - hudOffsetY,
					cardIndex: bestIdx,
				},
			};
		}
	}

	return {
		recalledAny: false,
		focusIdx: inView[0] ?? matching[0],
		focusTarget: null,
	};
}

/** Step zoom interpolation + decoupled 2nd-order spring camera rig. Returns true if camera moved. */
export function stepCameraRig(
	cam: CameraRigState,
	driftStates: readonly DriftState[],
	params: {
		dt: number;
		physDt: number;
		viewMode: "cosmos" | "grid";
		pickedIndex: number | null;
		isPinching: boolean;
		isPanningSky: boolean;
		stageW: number;
		stageH: number;
		worldW: number;
		worldH: number;
	},
): boolean {
	let cameraMoved = false;
	const { dt, physDt, viewMode, pickedIndex, isPinching, isPanningSky, stageW, stageH, worldW, worldH } =
		params;

	if (viewMode === "cosmos" && pickedIndex === null && !isPinching) {
		const zoomDiff = cam.camZoomTarget - cam.camZoom;
		if (Math.abs(zoomDiff) > 0.0005) {
			const step = cam.camZoom + zoomDiff * (1 - Math.exp(-dt * 15));
			applyZoomAtPointToCamera(cam, step, cam.zoomAnchorX, cam.zoomAnchorY, stageW, stageH);
			cameraMoved = true;
		} else if (cam.camZoom !== cam.camZoomTarget) {
			applyZoomAtPointToCamera(
				cam,
				cam.camZoomTarget,
				cam.zoomAnchorX,
				cam.zoomAnchorY,
				stageW,
				stageH,
			);
			cameraMoved = true;
		}
	}

	if (viewMode === "cosmos" && pickedIndex === null && !isPinching) {
		if (!isPanningSky) {
			if (cam.camFocusTarget) {
				if (cam.camFocusTarget.cardIndex !== undefined) {
					const tracked = driftStates[cam.camFocusTarget.cardIndex];
					if (tracked) {
						const hudOffsetY = (stageH * 0.04) / Math.max(cam.camZoom, 0.5);
						cam.camFocusTarget.x = cam.camX + wrapDelta(tracked.x - cam.camX, worldW);
						cam.camFocusTarget.y =
							cam.camY + wrapDelta(tracked.y - cam.camY, worldH) - hudOffsetY;
					}
				}
				cam.camTargetX = cam.camFocusTarget.x;
				cam.camTargetY = cam.camFocusTarget.y;
				if (
					Math.hypot(cam.camTargetX - cam.camX, cam.camTargetY - cam.camY) < 1.2 &&
					Math.hypot(cam.camVelX, cam.camVelY) < 12
				) {
					cam.camFocusTarget = null;
				}
			} else if (Math.abs(cam.camVx) > 1.5 || Math.abs(cam.camVy) > 1.5) {
				cam.camTargetX += cam.camVx * physDt;
				cam.camTargetY += cam.camVy * physDt;
				const throwDecay = Math.exp(-physDt * 3.6);
				cam.camVx *= throwDecay;
				cam.camVy *= throwDecay;
			} else {
				cam.camVx = 0;
				cam.camVy = 0;
			}
		}

		const camErrX = cam.camTargetX - cam.camX;
		const camErrY = cam.camTargetY - cam.camY;
		if (
			Math.abs(camErrX) > 0.06 ||
			Math.abs(camErrY) > 0.06 ||
			Math.abs(cam.camVelX) > 0.6 ||
			Math.abs(cam.camVelY) > 0.6
		) {
			const omega = isPanningSky ? 21.5 : cam.camFocusTarget ? 10.5 : 14.0;
			const zeta = 0.96;
			const ax = omega * omega * camErrX - 2 * zeta * omega * cam.camVelX;
			const ay = omega * omega * camErrY - 2 * zeta * omega * cam.camVelY;

			cam.camVelX += ax * physDt;
			cam.camVelY += ay * physDt;
			cam.camX += cam.camVelX * physDt;
			cam.camY += cam.camVelY * physDt;

			const accelBlend = 1 - Math.exp(-physDt * 18);
			cam.camRigAx += (clamp(ax, -9500, 9500) - cam.camRigAx) * accelBlend;
			cam.camRigAy += (clamp(ay, -9500, 9500) - cam.camRigAy) * accelBlend;
			cameraMoved = true;
		} else {
			cam.camX = cam.camTargetX;
			cam.camY = cam.camTargetY;
			cam.camVelX = 0;
			cam.camVelY = 0;
			const zeroBlend = Math.exp(-physDt * 14);
			cam.camRigAx *= zeroBlend;
			cam.camRigAy *= zeroBlend;
			if (Math.abs(cam.camRigAx) < 1) cam.camRigAx = 0;
			if (Math.abs(cam.camRigAy) < 1) cam.camRigAy = 0;
		}
	} else {
		cam.camRigAx *= Math.exp(-physDt * 14);
		cam.camRigAy *= Math.exp(-physDt * 14);
	}

	return cameraMoved;
}

/** Step force-accumulated rigid-body drift + inertial X/Y nulls. Returns true if any card moved. */
export function stepDriftPhysics(
	driftStates: DriftState[],
	tagRecallTargets: Map<number, { tx: number; ty: number }>,
	params: {
		physDt: number;
		worldW: number;
		worldH: number;
		camRigAx: number;
		camRigAy: number;
		paused: boolean;
		pickedIndex: number | null;
		isPanningSky: boolean;
		isPinching: boolean;
		hoveredIndex: number | null;
		isMobile: boolean;
	},
): boolean {
	let changed = false;
	const { physDt, worldW, worldH, camRigAx, camRigAy, paused, pickedIndex, isPanningSky, isPinching, hoveredIndex, isMobile } =
		params;
	const len = driftStates.length;

	for (let i = 0; i < len; i++) {
		const d = driftStates[i];
		const recall = tagRecallTargets.get(i);
		const cardPaused =
			!recall &&
			(paused ||
				pickedIndex !== null ||
				(!isPanningSky && !isPinching && hoveredIndex === i));

		let fx = 0;
		let fy = 0;

		if (recall && pickedIndex === null) {
			const rdx = wrapDelta(recall.tx - d.x, worldW);
			const rdy = wrapDelta(recall.ty - d.y, worldH);
			const rdist = Math.hypot(rdx, rdy);
			const rspd = Math.hypot(d.vx, d.vy);
			if (rdist < 2.2 && rspd < 18) {
				d.x = posMod(recall.tx, worldW);
				d.y = posMod(recall.ty, worldH);
				d.vx *= 0.25;
				d.vy *= 0.25;
				d.resumeRamp = 0;
				tagRecallTargets.delete(i);
			} else {
				const pullK = 28 * d.mass;
				const dampC = 9.8 * d.mass;
				fx += rdx * pullK - d.vx * dampC;
				fy += rdy * pullK - d.vy * dampC;
				if (rdist > 14) {
					d.heading = Math.atan2(rdy, rdx);
				}
			}
		} else if (!cardPaused) {
			if (d.resumeRamp < 1) {
				d.resumeRamp = Math.min(1, d.resumeRamp + physDt / 0.35);
			}
			const ramp = d.resumeRamp * d.resumeRamp;
			const dtEff = physDt * ramp;
			d.driftTime += dtEff;

			const steer =
				Math.sin(d.driftTime * d.wanderFreq + d.wanderPhase) * 0.34 +
				Math.cos(d.driftTime * d.wanderFreq * 0.53 + d.tiltPhase) * 0.22;
			d.heading += steer * dtEff;

			const desiredVx = Math.cos(d.heading) * d.speed * ramp;
			const desiredVy = Math.sin(d.heading) * d.speed * ramp;
			const dragK = 3.1 * d.mass;
			fx += (desiredVx - d.vx) * dragK;
			fy += (desiredVy - d.vy) * dragK;
		} else {
			d.resumeRamp = 0;
			const brakeK = 8.5 * d.mass;
			fx -= d.vx * brakeK;
			fy -= d.vy * brakeK;
		}

		const curSpeed = Math.hypot(d.vx, d.vy);
		const sepWeight = clamp(1 - curSpeed / 260, 0, 1) * (recall ? 0.45 : 1);
		if (sepWeight > 0.02 && (!cardPaused || curSpeed > 2)) {
			let repFx = 0;
			let repFy = 0;
			for (let j = 0; j < len; j++) {
				if (i === j) continue;
				const o = driftStates[j];
				const dx = wrapDelta(d.x - o.x, worldW);
				const dy = wrapDelta(d.y - o.y, worldH);
				const avgDepth = (d.depth + o.depth) * 0.5;
				const sepX = 335 * avgDepth;
				const sepY = 195 * avgDepth;
				const nx = dx / sepX;
				const ny = dy / sepY;
				const d2 = nx * nx + ny * ny;
				if (d2 > 0.0001 && d2 < 1) {
					const dist = Math.sqrt(d2);
					const gap = 1 - dist;
					const overlapBoost =
						dist < 0.82 ? ((0.82 - dist) / 0.82) ** 2 * 220 : 0;
					const push = (gap * 115 + overlapBoost) * sepWeight * d.mass;
					repFx += (nx / dist) * push;
					repFy += (ny / dist) * push;
				}
			}

			const repMag = Math.hypot(repFx, repFy);
			if (repMag > 0.01) {
				const maxRep = 320 * d.mass;
				if (repMag > maxRep) {
					const scale = maxRep / repMag;
					repFx *= scale;
					repFy *= scale;
				}
				fx += repFx;
				fy += repFy;

				// Gently steer heading away from neighbors so cards glide around each other instead of piling up
				if (!recall && !cardPaused && repMag > 16) {
					const repAngle = Math.atan2(repFy, repFx);
					const angleDiff = Math.atan2(
						Math.sin(repAngle - d.heading),
						Math.cos(repAngle - d.heading),
					);
					const steerWeight = clamp(repMag / (140 * d.mass), 0, 1);
					d.heading += angleDiff * Math.min(1, physDt * 1.65) * steerWeight;
				}
			}
		}

		const axCard = fx / d.mass;
		const ayCard = fy / d.mass;
		d.vx += axCard * physDt;
		d.vy += ayCard * physDt;

		if (cardPaused && Math.hypot(d.vx, d.vy) < 0.35) {
			d.vx = 0;
			d.vy = 0;
		}

		if (d.vx !== 0 || d.vy !== 0) {
			d.x = posMod(d.x + d.vx * physDt, worldW);
			d.y = posMod(d.y + d.vy * physDt, worldH);
			changed = true;
		}

		if (Math.abs(d.blastScaleRatio - 1) > 0.001) {
			d.blastScaleRatio = 1 + (d.blastScaleRatio - 1) * Math.exp(-physDt * 6.2);
			changed = true;
		} else {
			d.blastScaleRatio = 1;
		}

		const inertDriveX = clamp(
			-camRigAx * 0.011 * d.mass + clamp(axCard * 0.003, -240, 240),
			-2200,
			2200,
		);
		const inertDriveY = clamp(
			-camRigAy * 0.011 * d.mass + clamp(ayCard * 0.003, -240, 240),
			-2200,
			2200,
		);
		const nullK = 108 / Math.sqrt(d.mass);
		const nullC = 15.8;
		const nullAx = nullK * (0 - d.nullX) - nullC * d.nullVx + inertDriveX;
		const nullAy = nullK * (0 - d.nullY) - nullC * d.nullVy + inertDriveY;

		if (
			Math.abs(inertDriveX) > 2 ||
			Math.abs(inertDriveY) > 2 ||
			Math.abs(d.nullX) > 0.04 ||
			Math.abs(d.nullY) > 0.04 ||
			Math.abs(d.nullVx) > 0.25 ||
			Math.abs(d.nullVy) > 0.25
		) {
			d.nullVx += nullAx * physDt;
			d.nullVy += nullAy * physDt;
			d.nullX = clamp(d.nullX + d.nullVx * physDt, -38, 38);
			d.nullY = clamp(d.nullY + d.nullVy * physDt, -38, 38);
			changed = true;
		} else {
			d.nullX = 0;
			d.nullY = 0;
			d.nullVx = 0;
			d.nullVy = 0;
		}

		const targetTiltY = isMobile
			? 0
			: clamp(d.nullX * 0.34 + d.vx * 0.0085, -11.5, 11.5);
		const targetTiltX = isMobile
			? 0
			: clamp(-d.nullY * 0.28 - d.vy * 0.007, -9.5, 9.5);
		const tiltBlend = 1 - Math.exp(-physDt * 12);
		if (
			Math.abs(targetTiltX - d.tiltX) > 0.03 ||
			Math.abs(targetTiltY - d.tiltY) > 0.03
		) {
			d.tiltX += (targetTiltX - d.tiltX) * tiltBlend;
			d.tiltY += (targetTiltY - d.tiltY) * tiltBlend;
			changed = true;
		} else {
			d.tiltX = targetTiltX;
			d.tiltY = targetTiltY;
		}

		const targetTilt =
			d.baseTilt +
			Math.sin(d.driftTime * (d.wanderFreq * 1.4) + d.tiltPhase) * 2.1 +
			clamp(d.nullX * 0.09, -3.5, 3.5);
		if (Math.abs(d.blastSpin) > 0.25 || Math.abs(targetTilt - d.renderTilt) > 0.08) {
			d.renderTilt += d.blastSpin * physDt;
			d.blastSpin *= Math.exp(-physDt * 4.4);
			d.renderTilt += (targetTilt - d.renderTilt) * (1 - Math.exp(-physDt * 3.2));
			changed = true;
		} else {
			d.blastSpin = 0;
			d.renderTilt = targetTilt;
		}
	}

	return changed;
}

export function applyDriftTransformsToDom(params: {
	driftCardEls: readonly (HTMLButtonElement | null)[];
	driftStates: readonly DriftState[];
	friends: readonly StarFriend[];
	selectedTag: string;
	hoveredIndex: number | null;
	pickedIndex: number | null;
	camX: number;
	camY: number;
	camZoom: number;
	worldW: number;
	worldH: number;
	stageW: number;
	stageH: number;
	driftBoxW: number;
	driftBoxH: number;
	cardLod: number;
	isMobile: boolean;
}): void {
	const {
		driftCardEls,
		driftStates,
		friends,
		selectedTag,
		hoveredIndex,
		pickedIndex,
		camX,
		camY,
		camZoom,
		worldW,
		worldH,
		stageW,
		stageH,
		driftBoxW,
		driftBoxH,
		cardLod,
		isMobile,
	} = params;

	const halfW = driftBoxW / 2;
	const halfH = driftBoxH / 2;
	const cullPadX = halfW * 1.45 + 48;
	const cullPadY = halfH * 1.45 + 48;

	for (let i = 0; i < driftStates.length; i++) {
		const el = driftCardEls[i];
		if (!el) continue;
		const d = driftStates[i];
		const dx = wrapDelta(d.x - camX, worldW);
		const dy = wrapDelta(d.y - camY, worldH);
		const sx = stageW / 2 + (dx + d.nullX) * camZoom;
		const sy = stageH / 2 + (dy + d.nullY) * camZoom;

		const offscreen =
			sx < -cullPadX ||
			sx > stageW + cullPadX ||
			sy < -cullPadY ||
			sy > stageH + cullPadY;
		if (offscreen || pickedIndex === i) {
			if (el.style.visibility !== "hidden") {
				el.style.visibility = "hidden";
			}
			if (pickedIndex === i && !offscreen && !el.style.transform) {
				const scale = (DRIFT_BASE_SCALE * d.depth * camZoom * d.blastScaleRatio) / cardLod;
				el.style.transform = `translate3d(${(sx - halfW).toFixed(1)}px, ${(sy - halfH).toFixed(1)}px, 0) scale(${scale.toFixed(4)}) rotate(${d.renderTilt.toFixed(2)}deg)`;
			}
			continue;
		}

		const marginX = Math.max(0, worldW / 2 - Math.abs(dx));
		const marginY = Math.max(0, worldH / 2 - Math.abs(dy));
		const seamFade = Math.min(1, marginX / 48, marginY / 48);
		const matched =
			selectedTag === "all" || Boolean(friends[i].tags?.includes(selectedTag));
		const cardBaseOp = matched ? (hoveredIndex === i ? 1 : d.baseOpacity) : 0.1;
		const scale = (DRIFT_BASE_SCALE * d.depth * camZoom * d.blastScaleRatio) / cardLod;

		if (el.style.visibility !== "visible") {
			el.style.visibility = "visible";
		}
		const has3dTilt =
			!isMobile && (Math.abs(d.tiltX) > 0.08 || Math.abs(d.tiltY) > 0.08);
		el.style.transform = has3dTilt
			? `translate3d(${(sx - halfW).toFixed(1)}px, ${(sy - halfH).toFixed(1)}px, 0) perspective(920px) rotateX(${d.tiltX.toFixed(2)}deg) rotateY(${d.tiltY.toFixed(2)}deg) scale(${scale.toFixed(4)}) rotate(${d.renderTilt.toFixed(2)}deg)`
			: `translate3d(${(sx - halfW).toFixed(1)}px, ${(sy - halfH).toFixed(1)}px, 0) scale(${scale.toFixed(4)}) rotate(${d.renderTilt.toFixed(2)}deg)`;
		el.style.opacity = (cardBaseOp * seamFade).toFixed(3);
		el.style.pointerEvents = !matched || seamFade < 0.08 ? "none" : "";
	}
}
