import { wrapDelta } from "./helpers";
import type { ShootingStar, StarDot } from "./types";

const STAR_COLORS = ["#ffffff", "#fff4e8", "#ffd9bc", "#cbe8ff", "#c6f2e8"];
const LIGHT_STAR_COLORS = [
	"#c26a2a",
	"#4a7599",
	"#2e8571",
	"#b58428",
	"#8a7a6c",
];

/** Create star particles tiled over an oversized 1.6x viewport torus. */
export function createStars(w: number, h: number, isMobile: boolean): StarDot[] {
	const tileW = w * 1.6;
	const tileH = h * 1.6;
	const count = isMobile
		? Math.min(130, Math.max(80, Math.floor((tileW * tileH) / 11000)))
		: Math.min(440, Math.max(220, Math.floor((tileW * tileH) / 5600)));

	return Array.from({ length: count }, (_, i) => {
		const depth = 0.2 + Math.random() * 0.85;
		return {
			x: Math.random() * tileW,
			y: Math.random() * tileH,
			r: 0.55 + depth * 1.2,
			depth,
			alpha: 0.25 + Math.random() * 0.68,
			twinkleSpeed: 0.55 + Math.random() * 1.8,
			twinklePhase: Math.random() * Math.PI * 2,
			color: STAR_COLORS[i % STAR_COLORS.length],
			lightColor: LIGHT_STAR_COLORS[i % LIGHT_STAR_COLORS.length],
		};
	});
}

export interface StarfieldFrameParams {
	stageW: number;
	stageH: number;
	camX: number;
	camY: number;
	camZoom: number;
	pointerNormX: number;
	pointerNormY: number;
	isMobile: boolean;
	isDarkTheme: boolean;
	prefersReducedMotion: boolean;
	paused: boolean;
	nowSec: number;
	dt: number;
}

/** Render twinkling stars and occasional shooting stars onto the cosmos canvas. */
export function drawStarfieldFrame(
	ctx: CanvasRenderingContext2D,
	stars: readonly StarDot[],
	shootingStars: ShootingStar[],
	p: StarfieldFrameParams,
): void {
	const { stageW, stageH, camX, camY, camZoom, isMobile, isDarkTheme } = p;
	ctx.clearRect(0, 0, stageW, stageH);
	const halfW = stageW / 2;
	const halfH = stageH / 2;
	const tileW = stageW * 1.6;
	const tileH = stageH * 1.6;

	for (let i = 0; i < stars.length; i++) {
		const s = stars[i];
		// Wrap on oversized 1.6x tile BEFORE scaling -> wrap seam stays strictly off-screen at all zoom levels (55%-215%)!
		const zoomFactor = 1 + (camZoom - 1) * 0.24 * s.depth;
		const dx = wrapDelta(s.x - camX * s.depth * 0.36, tileW);
		const dy = wrapDelta(s.y - camY * s.depth * 0.36, tileH);
		const px = halfW + dx * zoomFactor - p.pointerNormX * 12 * s.depth;
		const py = halfH + dy * zoomFactor - p.pointerNormY * 10 * s.depth;
		if (px < -12 || px > stageW + 12 || py < -12 || py > stageH + 12) continue;

		const tw = p.prefersReducedMotion
			? 1
			: 0.55 + 0.45 * Math.sin(p.nowSec * s.twinkleSpeed + s.twinklePhase);
		const sr = s.r * (0.85 + camZoom * 0.15);

		const starAlphaScale = isDarkTheme ? 1 : 0.62;
		ctx.globalAlpha = Math.min(1, s.alpha * tw * starAlphaScale);
		ctx.fillStyle = isDarkTheme ? s.color : s.lightColor;
		// Fast fillRect for sub-1.35px stars avoids expensive per-star path tessellation on mobile GPUs
		if (sr < 1.35 || isMobile) {
			const d = sr * 1.85;
			ctx.fillRect(px - sr, py - sr, d, d);
		} else {
			ctx.beginPath();
			ctx.arc(px, py, sr, 0, Math.PI * 2);
			ctx.fill();
		}

		if (!isMobile && sr > 1.45 && tw > 0.82) {
			ctx.globalAlpha = (isDarkTheme ? 0.25 : 0.22) * tw;
			ctx.fillRect(px - sr * 2.4, py - 0.35, sr * 4.8, 0.7);
			ctx.fillRect(px - 0.35, py - sr * 2.4, 0.7, sr * 4.8);
		}
	}

	if (
		!p.prefersReducedMotion &&
		!p.paused &&
		shootingStars.length < 2 &&
		Math.random() < p.dt * 0.28
	) {
		const fromLeft = Math.random() > 0.3;
		shootingStars.push({
			x: fromLeft
				? Math.random() * stageW * 0.6
				: stageW * (0.4 + Math.random() * 0.6),
			y: Math.random() * stageH * 0.38,
			vx: (fromLeft ? 1 : -1) * (460 + Math.random() * 260),
			vy: 160 + Math.random() * 140,
			len: 85 + Math.random() * 75,
			life: 0,
			maxLife: 0.75 + Math.random() * 0.45,
		});
	}

	for (let i = shootingStars.length - 1; i >= 0; i--) {
		const m = shootingStars[i];
		m.life += p.dt;
		m.x += m.vx * p.dt;
		m.y += m.vy * p.dt;

		const progress = m.life / m.maxLife;
		if (progress >= 1) {
			shootingStars.splice(i, 1);
			continue;
		}

		const fade = Math.sin(progress * Math.PI);
		const speedMag = Math.hypot(m.vx, m.vy) || 1;
		const tx = m.x - (m.vx / speedMag) * m.len;
		const ty = m.y - (m.vy / speedMag) * m.len;

		const grad = ctx.createLinearGradient(m.x, m.y, tx, ty);
		if (isDarkTheme) {
			grad.addColorStop(0, `rgba(255, 244, 232, ${0.85 * fade})`);
			grad.addColorStop(0.35, `rgba(238, 124, 55, ${0.42 * fade})`);
			grad.addColorStop(1, "rgba(238, 124, 55, 0)");
		} else {
			grad.addColorStop(0, `rgba(217, 108, 39, ${0.65 * fade})`);
			grad.addColorStop(0.4, `rgba(184, 121, 20, ${0.28 * fade})`);
			grad.addColorStop(1, "rgba(184, 121, 20, 0)");
		}

		ctx.globalAlpha = 1;
		ctx.strokeStyle = grad;
		ctx.lineWidth = 1.6;
		ctx.lineCap = "round";
		ctx.beginPath();
		ctx.moveTo(m.x, m.y);
		ctx.lineTo(tx, ty);
		ctx.stroke();
	}

	ctx.globalAlpha = 1;
}
