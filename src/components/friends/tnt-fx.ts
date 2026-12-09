import { clamp, mulberry32 } from "./helpers";
import type { McExplosionSprite, TntVisualState } from "./types";
import { TNT_PRIME_DURATION } from "./types";

const MC_FUSE_URL = "/assets/audio/mc-fuse.mp3";
const MC_EXPLODE_URLS = [
	"/assets/audio/mc-explode1.mp3",
	"/assets/audio/mc-explode2.mp3",
	"/assets/audio/mc-explode3.mp3",
	"/assets/audio/mc-explode4.mp3",
];

const PUFF_MASKS: readonly (readonly string[])[] = [
	[
		"..####..",
		".######.",
		"########",
		"########",
		"########",
		"########",
		".######.",
		"..####..",
	],
	[
		"..####..",
		".######.",
		"########",
		"#######.",
		"########",
		".######.",
		"..####..",
		"........",
	],
	[
		"...##...",
		".######.",
		".######.",
		"#######.",
		".######.",
		"..####..",
		"........",
		"........",
	],
	[
		"........",
		"..####..",
		".#####..",
		".######.",
		"..####..",
		"...##...",
		"........",
		"........",
	],
	[
		"........",
		"..###...",
		".#####..",
		".####...",
		"..###...",
		"........",
		"........",
		"........",
	],
	[
		"........",
		"........",
		"..###...",
		"..####..",
		"..###...",
		"........",
		"........",
		"........",
	],
	[
		"........",
		"........",
		"...##...",
		"..###...",
		"...#....",
		"........",
		"........",
		"........",
	],
	[
		"........",
		"........",
		"........",
		"...##...",
		"...#....",
		"........",
		"........",
		"........",
	],
];

function makePuffSet(palette: readonly [string, string, string, string]): HTMLCanvasElement[] {
	const rand = mulberry32(palette[0].charCodeAt(1) * 997);
	return PUFF_MASKS.map((mask) => {
		const c = document.createElement("canvas");
		c.width = 8;
		c.height = 8;
		const ctx = c.getContext("2d");
		if (!ctx) return c;
		for (let y = 0; y < 8; y++) {
			for (let x = 0; x < 8; x++) {
				if (mask[y][x] !== "#") continue;
				const shade = (x + y) / 14 + (rand() - 0.5) * 0.28;
				const col =
					shade < 0.35
						? palette[0]
						: shade < 0.62
							? palette[1]
							: shade < 0.85
								? palette[2]
								: palette[3];
				ctx.fillStyle = col;
				ctx.fillRect(x, y, 1, 1);
			}
		}
		return c;
	});
}

export interface TntFxController {
	readonly visual: TntVisualState;
	hasParticles: () => boolean;
	ensurePuffSprites: () => void;
	scheduleSpritePrebuild: (isMobile: boolean) => void;
	cancelSpritePrebuild: () => void;
	preloadMcTntAudio: () => void;
	startPriming: (fxW: number, fxH: number, isMobile: boolean) => TntVisualState;
	triggerExplosion: (fxW: number, fxH: number, isMobile: boolean) => TntVisualState;
	stepFrame: (params: {
		dt: number;
		fxW: number;
		fxH: number;
		isMobile: boolean;
		fxCtx: CanvasRenderingContext2D | null;
		skyLayerEl: HTMLDivElement | undefined;
		onDetonate: () => void;
	}) => boolean;
	dispose: () => void;
}

export function createTntFxController(): TntFxController {
	const visual: TntVisualState = {
		phase: "idle",
		flashWhite: false,
		scale: 1,
		posX: 0,
		posY: 0,
		rotX: -24,
		rotY: 35,
		rotZ: 0,
		jitterX: 0,
		jitterY: 0,
		shadowOpacity: 0,
		shadowScale: 1,
		blastFlashAlpha: 0,
		fxHasContent: false,
	};

	let tntElapsed = 0;
	let tntSparkAccum = 0;
	let blastShakeElapsed = 0;
	let blastShakeActive = false;
	const mcParticles: McExplosionSprite[] = [];
	const explosionFrames: HTMLCanvasElement[][] = [];
	let poofFrames: HTMLCanvasElement[] = [];
	let smokeFrames: HTMLCanvasElement[] = [];

	let spriteBuildIdleId: number | null = null;
	let spriteBuildDone = false;
	let spriteBuildNextVariant = 0;
	let spriteBuildNextFrame = 0;
	let spriteBuildLobesCache: Array<{
		x: number;
		y: number;
		r: number;
		phase: number;
	}> | null = null;
	let spriteBuildDitherCache: Float32Array | null = null;
	let spriteBuildSmoothErodeCache: Float32Array | null = null;

	let tntAudioCtx: AudioContext | null = null;
	let mcFuseBuffer: AudioBuffer | null = null;
	const mcExplodeBuffers: Array<AudioBuffer | null> = [null, null, null, null];
	let mcAudioPreloadStarted = false;
	let activeFuseSource: AudioBufferSourceNode | null = null;
	let activeFuseEl: HTMLAudioElement | null = null;

	function ensurePuffSprites(): void {
		if (typeof document === "undefined" || poofFrames.length > 0) return;
		poofFrames = makePuffSet(["#ffffff", "#efefef", "#d4d4d4", "#b4b4b4"]);
		smokeFrames = makePuffSet(["#9a9a9a", "#7c7c7c", "#5e5e5e", "#424242"]);
	}

	function initExplosionVariantSeed(v: number): void {
		const rand = mulberry32(90421 + v * 7919);
		spriteBuildLobesCache = Array.from({ length: 10 }, (_, idx) => {
			const ang = (idx / 10) * Math.PI * 2 + (rand() - 0.5) * 0.55;
			const dist = idx < 3 ? rand() * 0.24 : 0.28 + rand() * 0.34;
			return {
				x: Math.cos(ang) * dist,
				y: Math.sin(ang) * dist,
				r: 0.34 + rand() * 0.24,
				phase: rand() * Math.PI * 2,
			};
		});
		const dither = new Float32Array(32 * 32);
		const erodeNoise = new Float32Array(32 * 32);
		for (let i = 0; i < 32 * 32; i++) {
			dither[i] = rand();
			erodeNoise[i] = rand();
		}
		const smoothErode = new Float32Array(32 * 32);
		for (let y = 0; y < 32; y++) {
			for (let x = 0; x < 32; x++) {
				const x1 = Math.min(31, x + 1);
				const y1 = Math.min(31, y + 1);
				smoothErode[y * 32 + x] =
					(erodeNoise[y * 32 + x] +
						erodeNoise[y * 32 + x1] +
						erodeNoise[y1 * 32 + x] +
						erodeNoise[y1 * 32 + x1]) *
					0.25;
			}
		}
		spriteBuildDitherCache = dither;
		spriteBuildSmoothErodeCache = smoothErode;
	}

	function buildMinecraftSpriteChunk(maxFrames: number, isMobile: boolean): boolean {
		if (typeof document === "undefined" || spriteBuildDone) return true;
		ensurePuffSprites();

		const targetVariants = isMobile ? 1 : 3;
		let built = 0;

		while (spriteBuildNextVariant < targetVariants && built < maxFrames) {
			if (spriteBuildNextFrame === 0) {
				initExplosionVariantSeed(spriteBuildNextVariant);
				if (!explosionFrames[spriteBuildNextVariant]) {
					explosionFrames[spriteBuildNextVariant] = [];
				}
			}
			const lobes = spriteBuildLobesCache!;
			const dither = spriteBuildDitherCache!;
			const smoothErode = spriteBuildSmoothErodeCache!;
			const f = spriteBuildNextFrame;

			const canvas = document.createElement("canvas");
			canvas.width = 32;
			canvas.height = 32;
			const ctx = canvas.getContext("2d");
			if (ctx) {
				const img = ctx.createImageData(32, 32);
				const data = img.data;
				const t = f / 15;
				const cloudScale =
					f === 0
						? 0.48
						: f === 1
							? 0.74
							: f <= 5
								? 0.86 + (f - 2) * 0.045
								: 1.0 + (f - 5) * 0.015;
				const erodeCutoff =
					f < 4 ? -0.3 : f < 10 ? (f - 3) * 0.105 : 0.63 + (f - 9) * 0.058;
				const baseLum =
					f === 0
						? 255
						: f <= 2
							? 248 - f * 6
							: f <= 6
								? 234 - (f - 2) * 14
								: Math.max(76, 178 - (f - 6) * 11.5);
				const spread = 1 + t * 0.28;

				for (let py = 0; py < 32; py++) {
					for (let px = 0; px < 32; px++) {
						const nx = (px - 15.5) / (14.5 * cloudScale);
						const ny = (py - 15.5) / (14.5 * cloudScale);
						const distC = Math.hypot(nx, ny);
						if (distC > 1.15) continue;

						let field = 0;
						for (let l = 0; l < lobes.length; l++) {
							const lb = lobes[l];
							const dx = nx - lb.x * spread;
							const dy = ny - lb.y * spread;
							const d2 = dx * dx + dy * dy;
							const r2 = lb.r * lb.r;
							if (d2 < r2 * 2.1) {
								field += Math.max(0, 1 - d2 / (r2 * 1.45));
							}
						}

						const idx = py * 32 + px;
						const pixNoise = dither[idx];
						const chunkNoise = smoothErode[idx];
						const centerHollow =
							f >= 5
								? Math.max(0, 1 - distC / (0.45 + (f - 5) * 0.065)) *
									(0.28 + (f - 5) * 0.075)
								: 0;
						const density =
							field * 0.72 + (chunkNoise - 0.5) * 0.34 - centerHollow;
						if (density < 0.34 + erodeCutoff) continue;

						const shadeDir = (-nx * 0.55 - ny * 0.65) * 28;
						const depthBoost = clamp((density - (0.34 + erodeCutoff)) * 42, -16, 26);
						const grain = (pixNoise - 0.5) * 26;
						const rawLum = clamp(baseLum + shadeDir + depthBoost + grain, 48, 255);
						const qLum = Math.round(rawLum / 16) * 16;

						const o = idx * 4;
						data[o] = clamp(qLum + (f <= 1 ? 4 : 0), 0, 255);
						data[o + 1] = clamp(qLum + (f === 0 ? 2 : 0), 0, 255);
						data[o + 2] = clamp(qLum - (f <= 1 ? 3 : 0), 0, 255);
						data[o + 3] = 255;
					}
				}
				ctx.putImageData(img, 0, 0);
			}
			explosionFrames[spriteBuildNextVariant].push(canvas);
			spriteBuildNextFrame++;
			built++;

			if (spriteBuildNextFrame >= 16) {
				spriteBuildNextFrame = 0;
				spriteBuildNextVariant++;
			}
		}

		if (spriteBuildNextVariant >= targetVariants) {
			spriteBuildDone = true;
			spriteBuildLobesCache = null;
			spriteBuildDitherCache = null;
			spriteBuildSmoothErodeCache = null;
			return true;
		}
		return false;
	}

	function scheduleSpritePrebuild(isMobile: boolean): void {
		if (spriteBuildDone || spriteBuildIdleId !== null || typeof window === "undefined") {
			return;
		}
		const runChunk = () => {
			spriteBuildIdleId = null;
			const done = buildMinecraftSpriteChunk(isMobile ? 2 : 4, isMobile);
			if (!done) {
				scheduleSpritePrebuild(isMobile);
			}
		};
		if (typeof window.requestIdleCallback === "function") {
			spriteBuildIdleId = window.requestIdleCallback(runChunk, { timeout: 220 });
		} else {
			spriteBuildIdleId = setTimeout(runChunk, 40) as unknown as number;
		}
	}

	function cancelSpritePrebuild(): void {
		if (spriteBuildIdleId === null || typeof window === "undefined") return;
		if (typeof window.cancelIdleCallback === "function") {
			window.cancelIdleCallback(spriteBuildIdleId);
		} else {
			clearTimeout(spriteBuildIdleId);
		}
		spriteBuildIdleId = null;
	}

	function spawnLaunchPuff(x: number, y: number, isMobile: boolean): void {
		const count = isMobile ? 8 : 14;
		for (let i = 0; i < count; i++) {
			const ang = -Math.PI * (0.15 + Math.random() * 0.7);
			const spd = 90 + Math.random() * 240;
			mcParticles.push({
				kind: i % 3 === 0 ? "smoke" : "poof",
				x: x + (Math.random() - 0.5) * 44,
				y: y + (Math.random() - 0.5) * 16,
				vx: Math.cos(ang) * spd,
				vy: Math.sin(ang) * spd,
				size: 30 + Math.random() * 28,
				variant: 0,
				flipX: Math.random() < 0.5,
				flipY: Math.random() < 0.5,
				delay: 0,
				life: 0,
				maxLife: 0.34 + Math.random() * 0.24,
				drag: 3.4,
				gravity: -28,
			});
		}
	}

	function spawnFuseSmoke(fxW: number, fxH: number): void {
		const cx = fxW / 2 + visual.posX + visual.jitterX;
		const cy = fxH / 2 + visual.posY - 54 * visual.scale + visual.jitterY;
		mcParticles.push({
			kind: Math.random() < 0.72 ? "smoke" : "poof",
			x: cx + (Math.random() - 0.5) * 14,
			y: cy + (Math.random() - 0.5) * 8,
			vx: (Math.random() - 0.5) * 34,
			vy: -(52 + Math.random() * 58),
			size: 20 + Math.random() * 14,
			variant: 0,
			flipX: Math.random() < 0.5,
			flipY: Math.random() < 0.5,
			delay: 0,
			life: 0,
			maxLife: 0.38 + Math.random() * 0.24,
			drag: 2.2,
			gravity: -22,
		});
	}

	function spawnMinecraftExplosion(
		cx: number,
		cy: number,
		fxW: number,
		fxH: number,
		isMobile: boolean,
	): void {
		if (!spriteBuildDone) {
			buildMinecraftSpriteChunk(64, isMobile);
		}
		const variantCount = Math.max(1, explosionFrames.length);
		const maxDist = Math.hypot(fxW / 2, fxH / 2) || 1;

		const stepX = isMobile
			? Math.max(150, fxW / 3.2)
			: Math.max(130, Math.min(200, fxW / 8));
		const stepY = isMobile
			? Math.max(160, fxH / 4.2)
			: Math.max(120, Math.min(180, fxH / 5.5));
		const cols = Math.max(1, Math.ceil(fxW / stepX));
		const rows = Math.max(1, Math.ceil(fxH / stepY));

		for (let r = 0; r <= rows; r++) {
			for (let c = 0; c <= cols; c++) {
				const px = (c / cols) * fxW + (Math.random() - 0.5) * stepX * 0.65;
				const py = (r / rows) * fxH + (Math.random() - 0.5) * stepY * 0.65;
				const dist = Math.hypot(px - cx, py - cy);
				const waveDelay = (dist / maxDist) * 0.13 + Math.random() * 0.04;
				const spriteSize = Math.max(stepX, stepY) * (1.45 + Math.random() * 0.65);

				mcParticles.push({
					kind: "explosion",
					x: px,
					y: py,
					vx: ((px - cx) / Math.max(40, dist)) * (25 + Math.random() * 45),
					vy: ((py - cy) / Math.max(40, dist)) * (25 + Math.random() * 45) - 12,
					size: spriteSize,
					variant: Math.floor(Math.random() * variantCount),
					flipX: Math.random() < 0.5,
					flipY: Math.random() < 0.5,
					delay: waveDelay,
					life: 0,
					maxLife: 0.62 + Math.random() * 0.26,
					drag: 3.0,
					gravity: -10,
				});
			}
		}

		const epicenterCount = isMobile ? 7 : 16;
		for (let i = 0; i < epicenterCount; i++) {
			const ang = (i / epicenterCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
			const rad =
				i < 3 ? Math.random() * 40 : 65 + Math.random() * (isMobile ? 120 : 190);
			mcParticles.push({
				kind: "explosion",
				x: cx + Math.cos(ang) * rad,
				y: cy + Math.sin(ang) * rad,
				vx: Math.cos(ang) * (50 + Math.random() * 90),
				vy: Math.sin(ang) * (50 + Math.random() * 90),
				size: (isMobile ? 170 : 210) + Math.random() * (isMobile ? 90 : 130),
				variant: Math.floor(Math.random() * variantCount),
				flipX: Math.random() < 0.5,
				flipY: Math.random() < 0.5,
				delay: i < 3 ? 0 : Math.random() * 0.06,
				life: 0,
				maxLife: 0.58 + Math.random() * 0.24,
				drag: 3.2,
				gravity: -8,
			});
		}

		const puffCount = isMobile ? 22 : 64;
		for (let i = 0; i < puffCount; i++) {
			const ang = (i / puffCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
			const spd = 220 + Math.random() * (isMobile ? 540 : 760);
			const isDarkSmoke = i % 4 === 0;
			mcParticles.push({
				kind: isDarkSmoke ? "smoke" : "poof",
				x: cx + Math.cos(ang) * (12 + Math.random() * 40),
				y: cy + Math.sin(ang) * (12 + Math.random() * 40),
				vx: Math.cos(ang) * spd,
				vy: Math.sin(ang) * spd,
				size: isDarkSmoke ? 26 + Math.random() * 24 : 36 + Math.random() * 44,
				variant: 0,
				flipX: Math.random() < 0.5,
				flipY: Math.random() < 0.5,
				delay: Math.random() * 0.05,
				life: 0,
				maxLife: 0.56 + Math.random() * 0.44,
				drag: 2.7 + Math.random() * 1.1,
				gravity: isDarkSmoke ? -36 : -14,
			});
		}
	}

	function drawBlastFx(
		ctx: CanvasRenderingContext2D,
		dt: number,
		fxW: number,
		fxH: number,
	): void {
		ctx.clearRect(0, 0, fxW, fxH);
		ctx.imageSmoothingEnabled = false;

		for (let i = mcParticles.length - 1; i >= 0; i--) {
			const p = mcParticles[i];
			if (p.delay > 0) {
				p.delay -= dt;
				continue;
			}
			p.life += dt;
			const prog = p.life / p.maxLife;
			if (prog >= 1) {
				mcParticles.splice(i, 1);
				continue;
			}
			const damp = Math.exp(-dt * p.drag);
			p.vx *= damp;
			p.vy = p.vy * damp + p.gravity * dt;
			p.x += p.vx * dt;
			p.y += p.vy * dt;

			let sprite: HTMLCanvasElement | undefined;
			if (p.kind === "explosion") {
				const set = explosionFrames[p.variant] || explosionFrames[0];
				if (set) {
					sprite = set[Math.min(15, Math.floor(prog * 16))];
				}
			} else if (p.kind === "poof") {
				sprite = poofFrames[Math.min(7, Math.floor(prog * 8))];
			} else {
				sprite = smokeFrames[Math.min(7, Math.floor(prog * 8))];
			}

			if (!sprite) continue;
			const s = Math.round(p.size);
			const dx = Math.round(p.x);
			const dy = Math.round(p.y);

			if (p.flipX || p.flipY) {
				ctx.save();
				ctx.translate(dx, dy);
				ctx.scale(p.flipX ? -1 : 1, p.flipY ? -1 : 1);
				ctx.drawImage(sprite, -Math.round(s / 2), -Math.round(s / 2), s, s);
				ctx.restore();
			} else {
				ctx.drawImage(sprite, dx - Math.round(s / 2), dy - Math.round(s / 2), s, s);
			}
		}
		visual.fxHasContent = true;
	}

	function getTntAudioContext(): AudioContext | null {
		if (typeof window === "undefined") return null;
		try {
			if (!tntAudioCtx) {
				const Ctx =
					window.AudioContext ||
					(window as unknown as { webkitAudioContext?: typeof AudioContext })
						.webkitAudioContext;
				if (!Ctx) return null;
				tntAudioCtx = new Ctx();
			}
			if (tntAudioCtx.state === "suspended") {
				void tntAudioCtx.resume();
			}
			return tntAudioCtx;
		} catch {
			return null;
		}
	}

	function preloadMcTntAudio(): void {
		if (mcAudioPreloadStarted || typeof window === "undefined") return;
		mcAudioPreloadStarted = true;
		const ctx = getTntAudioContext();
		if (!ctx) return;

		const loadBuf = async (url: string): Promise<AudioBuffer | null> => {
			try {
				const res = await fetch(url);
				if (!res.ok) return null;
				const arr = await res.arrayBuffer();
				return await ctx.decodeAudioData(arr);
			} catch {
				return null;
			}
		};

		void loadBuf(MC_FUSE_URL).then((buf) => {
			if (buf) mcFuseBuffer = buf;
		});
		MC_EXPLODE_URLS.forEach((url, idx) => {
			void loadBuf(url).then((buf) => {
				if (buf) mcExplodeBuffers[idx] = buf;
			});
		});
	}

	function stopActiveFuseAudio(): void {
		if (activeFuseSource) {
			try {
				activeFuseSource.stop();
			} catch {
				// ignore
			}
			activeFuseSource = null;
		}
		if (activeFuseEl) {
			try {
				activeFuseEl.pause();
				activeFuseEl.currentTime = 0;
			} catch {
				// ignore
			}
			activeFuseEl = null;
		}
	}

	function playTntLaunchAndFuse(durationSec: number): void {
		stopActiveFuseAudio();
		preloadMcTntAudio();
		const ctx = getTntAudioContext();

		if (ctx && mcFuseBuffer) {
			const now = ctx.currentTime;
			const src = ctx.createBufferSource();
			src.buffer = mcFuseBuffer;
			const gain = ctx.createGain();
			gain.gain.setValueAtTime(0.58, now);
			gain.gain.setValueAtTime(0.58, now + Math.max(0.05, durationSec - 0.06));
			gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
			src.connect(gain).connect(ctx.destination);
			src.start(now);
			src.stop(now + durationSec + 0.02);
			activeFuseSource = src;
			return;
		}

		try {
			const audio = new Audio(MC_FUSE_URL);
			audio.volume = 0.58;
			activeFuseEl = audio;
			void audio.play();
		} catch {
			// ignore
		}
	}

	function playTntExplosion(): void {
		stopActiveFuseAudio();
		const ctx = getTntAudioContext();
		const idx = Math.floor(Math.random() * MC_EXPLODE_URLS.length);
		const buf =
			mcExplodeBuffers[idx] ?? mcExplodeBuffers.find((b) => b !== null) ?? null;

		if (ctx && buf) {
			const now = ctx.currentTime;
			const src = ctx.createBufferSource();
			src.buffer = buf;
			src.playbackRate.value = 0.86 + Math.random() * 0.2;
			const gain = ctx.createGain();
			gain.gain.setValueAtTime(0.36, now);
			src.connect(gain).connect(ctx.destination);
			src.start(now);
			return;
		}

		try {
			const audio = new Audio(MC_EXPLODE_URLS[idx]);
			audio.volume = 0.36;
			void audio.play();
		} catch {
			// ignore
		}
	}

	function startPriming(fxW: number, fxH: number, isMobile: boolean): TntVisualState {
		ensurePuffSprites();
		scheduleSpritePrebuild(isMobile);
		visual.phase = "priming";
		tntElapsed = 0;
		visual.flashWhite = true;
		visual.scale = 1.52;
		visual.posX = 0;
		visual.posY = fxH * 0.52 + 76;
		visual.rotX = -38;
		visual.rotY = 22;
		visual.rotZ = -8;
		visual.jitterX = 0;
		visual.jitterY = 0;
		visual.shadowOpacity = 0;
		visual.shadowScale = 0.5;
		tntSparkAccum = 0;
		spawnLaunchPuff(fxW / 2, fxH - 18, isMobile);
		playTntLaunchAndFuse(TNT_PRIME_DURATION);
		return { ...visual };
	}

	function triggerExplosion(fxW: number, fxH: number, isMobile: boolean): TntVisualState {
		spawnMinecraftExplosion(fxW / 2, fxH / 2, fxW, fxH, isMobile);
		playTntExplosion();
		visual.blastFlashAlpha = 0.58;
		blastShakeActive = true;
		blastShakeElapsed = 0;
		visual.phase = "exploding";
		tntElapsed = 0;
		return { ...visual };
	}

	function stepFrame(params: {
		dt: number;
		fxW: number;
		fxH: number;
		isMobile: boolean;
		fxCtx: CanvasRenderingContext2D | null;
		skyLayerEl: HTMLDivElement | undefined;
		onDetonate: () => void;
	}): boolean {
		const { dt, fxW, fxH, isMobile, fxCtx, skyLayerEl } = params;
		let visualDirty = false;

		if (visual.phase === "priming") {
			if (!spriteBuildDone) {
				buildMinecraftSpriteChunk(isMobile ? 2 : 4, isMobile);
			}
			tntElapsed += dt;
			const t = tntElapsed;
			const startY = fxH * 0.52 + 76;
			const launchDur = 0.44;

			visual.flashWhite = Math.floor(t / 0.125) % 2 === 0;

			if (t < launchDur) {
				const u = t / launchDur;
				const easeOut = 1 - Math.pow(1 - u, 2.6);
				const arcLift = Math.sin(u * Math.PI) * 56 * (1 - u * 0.45);
				visual.posX = 0;
				visual.posY = startY * (1 - easeOut) - arcLift;
				visual.scale = 1.52 - 0.52 * easeOut;
				visual.rotX = -38 + 14 * easeOut;
				visual.rotY = 22 + 16 * easeOut;
				visual.rotZ = -8 * (1 - easeOut);
				visual.jitterX = 0;
				visual.jitterY = 0;
				visual.shadowOpacity = clamp((u - 0.3) / 0.7, 0, 1) * 0.54;
				visual.shadowScale = 0.5 + easeOut * 0.5;
			} else {
				const fuseT = t - launchDur;
				const fuseDur = TNT_PRIME_DURATION - launchDur;
				const fuseProg = clamp(fuseT / fuseDur, 0, 1);
				visual.posX = 0;
				visual.posY = 0;
				visual.rotX = -24;
				visual.rotY = 38 + fuseT * 14;
				visual.rotZ = 0;
				const h = clamp((fuseProg - 0.12) / 0.88, 0, 1);
				visual.scale = 1 + h * h * h * h * 0.38;
				visual.jitterX = 0;
				visual.jitterY = 0;
				visual.shadowOpacity = 0.56;
				visual.shadowScale = visual.scale;
			}

			tntSparkAccum += dt;
			while (tntSparkAccum >= 0.045) {
				tntSparkAccum -= 0.045;
				spawnFuseSmoke(fxW, fxH);
			}

			if (tntElapsed >= TNT_PRIME_DURATION) {
				params.onDetonate();
			}
			visualDirty = true;
		} else if (visual.phase === "exploding") {
			tntElapsed += dt;
			if (visual.blastFlashAlpha > 0) {
				visual.blastFlashAlpha = Math.max(0, visual.blastFlashAlpha - dt * 4.5);
				visualDirty = true;
			}
			if (tntElapsed > 1.25 && mcParticles.length === 0) {
				visual.phase = "idle";
				visual.blastFlashAlpha = 0;
				visualDirty = true;
			}
		}

		if (blastShakeActive) {
			blastShakeElapsed += dt;
			const decay = Math.exp(-blastShakeElapsed * 8.5);
			const amp = 13 * decay;
			if (amp < 0.25 || blastShakeElapsed > 0.45) {
				blastShakeActive = false;
				if (skyLayerEl) skyLayerEl.style.transform = "";
			} else if (skyLayerEl) {
				const sx = Math.sin(blastShakeElapsed * 74) * amp;
				const sy = Math.cos(blastShakeElapsed * 61 + 0.9) * amp * 0.85;
				skyLayerEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
			}
		}

		if (fxCtx) {
			if (mcParticles.length > 0) {
				drawBlastFx(fxCtx, dt, fxW, fxH);
				visualDirty = true;
			} else if (visual.fxHasContent) {
				fxCtx.clearRect(0, 0, fxW, fxH);
				visual.fxHasContent = false;
				visualDirty = true;
			}
		}

		return visualDirty;
	}

	function dispose(): void {
		cancelSpritePrebuild();
		stopActiveFuseAudio();
		if (tntAudioCtx) {
			void tntAudioCtx.close();
			tntAudioCtx = null;
		}
	}

	return {
		visual,
		hasParticles: () => mcParticles.length > 0,
		ensurePuffSprites,
		scheduleSpritePrebuild,
		cancelSpritePrebuild,
		preloadMcTntAudio,
		startPriming,
		triggerExplosion,
		stepFrame,
		dispose,
	};
}
