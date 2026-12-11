import { clamp } from "./helpers";
import {
	createMinecraftSpriteAtlas,
	EXPLOSION_FRAME_COUNT,
	EXPLOSION_TINT_LEVELS,
	GENERIC_FRAME_COUNT,
	POOF_TINT_LEVELS,
	SMOKE_TINT_LEVELS,
} from "./mc-explosion-sprites";
import type {
	BlastCardOrigin,
	McExplosionSprite,
	TntLaunchOrigin,
	TntVisualState,
} from "./types";
import { TNT_PRIME_DURATION } from "./types";

const MC_FUSE_URL = "/assets/audio/mc-fuse.mp3";
const MC_EXPLODE_URLS = [
	"/assets/audio/mc-explode1.mp3",
	"/assets/audio/mc-explode2.mp3",
	"/assets/audio/mc-explode3.mp3",
	"/assets/audio/mc-explode4.mp3",
];

/** Minecraft Java Edition runs game ticks at 20 TPS (50ms per tick). */
const MC_TICK_SEC = 0.05;
/** Vanilla `HugeExplosionSeedParticle` lives for exactly 8 ticks (400ms). */
const EMITTER_TOTAL_TICKS = 8;
/** Virtual 3D camera focal length (px) for depth-sorted billboard projection. */
const PERSPECTIVE_FOCAL = 720;

export interface TntFxController {
	readonly visual: TntVisualState;
	hasParticles: () => boolean;
	ensurePuffSprites: () => void;
	scheduleSpritePrebuild: (isMobile: boolean) => void;
	cancelSpritePrebuild: () => void;
	preloadMcTntAudio: () => void;
	startPriming: (
		fxW: number,
		fxH: number,
		isMobile: boolean,
		launchOrigin?: TntLaunchOrigin,
	) => TntVisualState;
	triggerExplosion: (
		fxW: number,
		fxH: number,
		isMobile: boolean,
		cardOrigins?: readonly BlastCardOrigin[],
	) => TntVisualState;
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
		clipTop: 0,
		blastFlashAlpha: 0,
		fxHasContent: false,
	};

	const sprites = createMinecraftSpriteAtlas();
	const mcParticles: McExplosionSprite[] = [];

	let tntElapsed = 0;
	let fuseTickAccum = 0;
	let blastShakeElapsed = 0;
	let blastShakeActive = false;
	let launchStartX = 280;
	let launchStartY = -360;
	let launchClipTop = 60;

	// Vanilla `HugeExplosionSeedParticle` 8-tick emitter state
	let emitterActive = false;
	let emitterTick = 0;
	let emitterTickAccum = 0;

	let tntAudioCtx: AudioContext | null = null;
	let mcFuseBuffer: AudioBuffer | null = null;
	const mcExplodeBuffers: Array<AudioBuffer | null> = [null, null, null, null];
	let mcAudioPreloadStarted = false;
	let activeFuseSource: AudioBufferSourceNode | null = null;
	let activeFuseEl: HTMLAudioElement | null = null;

	function randomRot90(): 0 | 1 | 2 | 3 {
		return (Math.floor(Math.random() * 4) & 3) as 0 | 1 | 2 | 3;
	}

	/**
	 * Vanilla `PrimedTnt.tick()` spawns dark `ParticleTypes.SMOKE` right above the block (`y + 0.5`)
	 * every game tick (50ms), rising gently upward with `friction = 0.96` and `gravity = -0.1`.
	 */
	function spawnFuseSmoke(): void {
		sprites.ensureGenericSprites();
		const ox = visual.posX + visual.jitterX + (Math.random() - 0.5) * 14;
		const oy =
			visual.posY -
			56 * visual.scale +
			visual.jitterY +
			(Math.random() - 0.5) * 6;
		mcParticles.push({
			kind: "smoke",
			x: ox,
			y: oy,
			z: 36 + (Math.random() - 0.5) * 18,
			vx: (Math.random() - 0.5) * 28,
			vy: -(48 + Math.random() * 42),
			vz: (Math.random() - 0.5) * 18,
			size: 16 + Math.random() * 14,
			variant: 0,
			tintIdx: Math.floor(Math.random() * SMOKE_TINT_LEVELS.length),
			flipX: Math.random() < 0.5,
			flipY: Math.random() < 0.5,
			rot90: randomRot90(),
			life: 0,
			maxLife: 0.42 + Math.random() * 0.28,
			tickFriction: 0.96,
			gravityY: -46,
		});
	}

	/** Subtle smoke puff just under the top Tab bar as the TNT is tossed out. */
	function spawnIgnitionPuff(fxH: number, isMobile: boolean): void {
		sprites.ensureGenericSprites();
		const count = isMobile ? 5 : 8;
		const puffX = launchStartX;
		const puffY = launchClipTop - fxH / 2 + 10;
		const throwAng = Math.atan2(-puffY, -puffX);
		for (let i = 0; i < count; i++) {
			const ang = throwAng + (Math.random() - 0.5) * 0.9;
			const spd = 45 + Math.random() * 125;
			const isSmoke = i % 2 === 0;
			mcParticles.push({
				kind: isSmoke ? "smoke" : "poof",
				x: puffX + (Math.random() - 0.5) * 28,
				y: puffY + (Math.random() - 0.5) * 10,
				z: (Math.random() - 0.5) * 30,
				vx: Math.cos(ang) * spd,
				vy: Math.sin(ang) * spd,
				vz: (Math.random() - 0.5) * 24,
				size: 14 + Math.random() * 14,
				variant: 0,
				tintIdx: Math.floor(
					Math.random() *
						(isSmoke ? SMOKE_TINT_LEVELS.length : POOF_TINT_LEVELS.length),
				),
				flipX: Math.random() < 0.5,
				flipY: Math.random() < 0.5,
				rot90: randomRot90(),
				life: 0,
				maxLife: 0.3 + Math.random() * 0.2,
				tickFriction: isSmoke ? 0.94 : 0.9,
				gravityY: -28,
			});
		}
	}

	/**
	 * Vanilla `HugeExplosionSeedParticle.tick()`:
	 * Runs for 8 ticks (`tickIdx = 0..7`). Each tick spawns 6 stationary `HugeExplosionParticle`
	 * instances in a 3D triangular distribution `(rand - rand) * 4.0`, with:
	 * - `quadSize = 2.0 * (1.0 - (tickIdx / 8) * 0.5)` (early ticks huge, trailing ticks smaller)
	 * - `lifetime = 6 + nextInt(4)` ticks (0.30s–0.45s crisp 16-frame playback)
	 * - `rCol = gCol = bCol = rand * 0.6 + 0.4` (distinct per-particle brightness contrast!)
	 */
	function emitHugeExplosionTick(
		tickIdx: number,
		fxW: number,
		fxH: number,
		isMobile: boolean,
	): void {
		if (!sprites.isReady()) {
			sprites.buildChunk(64, isMobile);
		}
		const variantCount = Math.max(1, sprites.explosionTinted.length);
		const perTickCount = isMobile ? 4 : 6;

		// 4.0-block vanilla radius mapped proportionally to the viewport around the TNT block
		const spreadX = isMobile
			? Math.min(fxW * 0.44, 240)
			: Math.min(fxW * 0.34, 430);
		const spreadY = isMobile
			? Math.min(fxH * 0.34, 240)
			: Math.min(fxH * 0.36, 330);
		const spreadZ = isMobile ? 160 : 250;

		const emitterProg = tickIdx / EMITTER_TOTAL_TICKS;
		// Exact vanilla HugeExplosionParticle size decay: 2.0 -> 1.0 across the 8 emitter ticks
		const vanillaQuadScale = 2.0 * (1.0 - emitterProg * 0.5);
		const baseUnit = isMobile ? 104 : 138;

		// On tick 0, add 2 blazing core clouds right on top of the TNT so it vanishes organically
		const totalThisTick = tickIdx === 0 ? perTickCount + 2 : perTickCount;

		for (let i = 0; i < totalThisTick; i++) {
			const isCoreFlash = tickIdx === 0 && i < 2;
			const spreadMult = isCoreFlash ? 0.24 : tickIdx === 0 ? 0.68 : 1.0;

			// Exact vanilla triangular distribution: (rand - rand) * spread
			const x = (Math.random() - Math.random()) * spreadX * spreadMult;
			const y = (Math.random() - Math.random()) * spreadY * spreadMult;
			const z = isCoreFlash
				? 60 + Math.random() * 80
				: (Math.random() - Math.random()) * spreadZ;

			const size = baseUnit * vanillaQuadScale * (0.9 + Math.random() * 0.22);

			// Exact vanilla lifetime: 6 + nextInt(4) ticks (slightly padded by 0.5 tick for crisp 60Hz readability)
			const lifetimeTicks = 6.5 + Math.floor(Math.random() * 4);
			const tintIdx = isCoreFlash
				? EXPLOSION_TINT_LEVELS.length - 1 - Math.floor(Math.random() * 2)
				: Math.floor(Math.random() * EXPLOSION_TINT_LEVELS.length);

			mcParticles.push({
				kind: "explosion",
				x,
				y,
				z,
				// Vanilla HugeExplosionParticle is completely stationary in world space!
				vx: 0,
				vy: 0,
				vz: 0,
				size,
				variant: Math.floor(Math.random() * variantCount),
				tintIdx,
				flipX: Math.random() < 0.5,
				flipY: Math.random() < 0.5,
				rot90: randomRot90(),
				life: 0,
				maxLife: lifetimeTicks * MC_TICK_SEC,
				tickFriction: 1,
				gravityY: 0,
			});
		}
	}

	/**
	 * Vanilla `Explosion.finalizeExplosion` radial `POOF` (`ExplodeParticle`) + `SMOKE` (`SmokeParticle`):
	 * - Every blasted Overview card acts like a destroyed Minecraft block:
	 *   spawns `POOF` at midpoint `((pos + center) / 2)` and dark `SMOKE` at `pos`,
	 *   with vanilla radial velocity `d7 = (0.5 / (dist / R + 0.1)) * (rand^2 + 0.3)`.
	 * - Supplemented by a 3D spherical shell of radial `POOF` & dark `SMOKE` around the epicenter.
	 */
	function spawnRadialPoofAndSmoke(
		fxW: number,
		fxH: number,
		isMobile: boolean,
		cardOrigins: readonly BlastCardOrigin[],
	): void {
		sprites.ensureGenericSprites();
		const epiX = fxW / 2;
		const epiY = fxH / 2;
		const blastRadius = Math.max(260, Math.min(fxW, fxH) * 0.44);
		const speedScale = isMobile ? 235 : 310;

		const pushPoof = (
			x: number,
			y: number,
			z: number,
			vx: number,
			vy: number,
			vz: number,
		) => {
			// Vanilla ExplodeParticle quadSize: 0.1 * (rand * rand * 6 + 1) -> crisp mix of small & chunky puffs
			const r = Math.random();
			const size = (isMobile ? 16 : 20) + r * r * (isMobile ? 34 : 46);
			// Vanilla ExplodeParticle lifetime: 16 / (rand * 0.8 + 0.2) + 2 ticks (compressed cleanly for web UX)
			const maxLife = 0.58 + 0.34 / (Math.random() * 0.72 + 0.28);
			mcParticles.push({
				kind: "poof",
				x,
				y,
				z,
				vx,
				vy,
				vz,
				size,
				variant: 0,
				tintIdx: Math.floor(Math.random() * POOF_TINT_LEVELS.length),
				flipX: Math.random() < 0.5,
				flipY: Math.random() < 0.5,
				rot90: randomRot90(),
				life: 0,
				maxLife,
				tickFriction: 0.9,
				gravityY: -38,
			});
		};

		const pushSmoke = (
			x: number,
			y: number,
			z: number,
			vx: number,
			vy: number,
			vz: number,
		) => {
			const size = (isMobile ? 16 : 20) + Math.random() * (isMobile ? 18 : 26);
			const maxLife = 0.78 + Math.random() * 0.88;
			mcParticles.push({
				kind: "smoke",
				x,
				y,
				z,
				vx,
				vy,
				vz,
				size,
				variant: 0,
				tintIdx: Math.floor(Math.random() * SMOKE_TINT_LEVELS.length),
				flipX: Math.random() < 0.5,
				flipY: Math.random() < 0.5,
				rot90: randomRot90(),
				life: 0,
				maxLife,
				tickFriction: 0.94,
				gravityY: -62,
			});
		};

		// 1. Card-block destruction bursts (each visible Overview card emits vanilla POOF + SMOKE)
		const maxCardBursts = isMobile ? 8 : 16;
		const stride = Math.max(1, Math.floor(cardOrigins.length / maxCardBursts));
		for (
			let i = 0;
			i < cardOrigins.length && i / stride < maxCardBursts;
			i += stride
		) {
			const origin = cardOrigins[i];
			const dx = origin.x - epiX;
			const dy = origin.y - epiY;
			const dz = (Math.random() - 0.5) * 140;
			const dist = Math.hypot(dx, dy, dz) || 1;
			const nx = dx / dist;
			const ny = dy / dist;
			const nz = dz / dist;

			const r = Math.random();
			const d7 = (0.5 / (dist / blastRadius + 0.1)) * (r * r + 0.3);
			const speed = clamp(d7 * speedScale, 120, isMobile ? 640 : 880);
			const vx = nx * speed;
			const vy = ny * speed;
			const vz = nz * speed * 0.5;

			// Vanilla POOF spawns halfway between block and explosion center
			pushPoof(
				dx * 0.5 + (Math.random() - 0.5) * 24,
				dy * 0.5 + (Math.random() - 0.5) * 24,
				dz * 0.5,
				vx * (0.85 + Math.random() * 0.3),
				vy * (0.85 + Math.random() * 0.3),
				vz,
			);
			// Vanilla SMOKE spawns right at the destroyed block position
			pushSmoke(
				dx + (Math.random() - 0.5) * 36,
				dy + (Math.random() - 0.5) * 24,
				dz,
				vx * (0.65 + Math.random() * 0.25),
				vy * (0.65 + Math.random() * 0.25),
				vz,
			);
		}

		// 2. Spherical 3D shockwave shell of radial POOF & dark SMOKE around the TNT epicenter
		const shellPoofCount = isMobile ? 18 : 42;
		for (let i = 0; i < shellPoofCount; i++) {
			// Uniform spherical direction
			const u = Math.random() * 2 - 1;
			const theta = Math.random() * Math.PI * 2;
			const s = Math.sqrt(Math.max(0, 1 - u * u));
			const nx = s * Math.cos(theta);
			const ny = s * Math.sin(theta);
			const nz = u;

			const spawnR = (0.14 + Math.random() * 0.55) * (isMobile ? 120 : 175);
			const r = Math.random();
			const d7 = (0.5 / (spawnR / blastRadius + 0.1)) * (r * r + 0.3);
			const speed = clamp(d7 * speedScale, 140, isMobile ? 680 : 960);

			pushPoof(
				nx * spawnR,
				ny * spawnR,
				nz * spawnR * 0.75,
				nx * speed,
				ny * speed,
				nz * speed * 0.6,
			);
		}

		const shellSmokeCount = isMobile ? 10 : 24;
		for (let i = 0; i < shellSmokeCount; i++) {
			const u = Math.random() * 2 - 1;
			const theta = Math.random() * Math.PI * 2;
			const s = Math.sqrt(Math.max(0, 1 - u * u));
			const nx = s * Math.cos(theta);
			const ny = s * Math.sin(theta);
			const nz = u;

			const spawnR = (0.28 + Math.random() * 0.65) * (isMobile ? 145 : 220);
			const r = Math.random();
			const d7 = (0.5 / (spawnR / blastRadius + 0.1)) * (r * r + 0.3);
			const speed = clamp(d7 * speedScale * 0.78, 95, isMobile ? 480 : 680);

			pushSmoke(
				nx * spawnR,
				ny * spawnR,
				nz * spawnR * 0.75,
				nx * speed,
				ny * speed,
				nz * speed * 0.55,
			);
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

		const epiX = fxW / 2;
		const epiY = fxH / 2;
		const ticksStep = dt / MC_TICK_SEC;

		// Step physics & cull expired particles
		for (let i = mcParticles.length - 1; i >= 0; i--) {
			const p = mcParticles[i];
			p.life += dt;
			if (p.life >= p.maxLife) {
				mcParticles.splice(i, 1);
				continue;
			}
			if (p.kind !== "explosion") {
				const damp = p.tickFriction < 1 ? p.tickFriction ** ticksStep : 1;
				p.vx *= damp;
				p.vy = p.vy * damp + p.gravityY * dt;
				p.vz *= damp;
				p.x += p.vx * dt;
				p.y += p.vy * dt;
				p.z += p.vz * dt;
			}
		}

		if (mcParticles.length === 0) {
			visual.fxHasContent = false;
			return;
		}

		// Painter's algorithm: sort back-to-front by 3D depth `z` so foreground puffs occlude background puffs
		mcParticles.sort((a, b) => a.z - b.z);

		for (let i = 0; i < mcParticles.length; i++) {
			const p = mcParticles[i];
			const prog = clamp(p.life / p.maxLife, 0, 0.9999);

			let sprite: HTMLCanvasElement | undefined;
			let sizeMult = 1;
			if (p.kind === "explosion") {
				const variantBuckets =
					sprites.explosionTinted[p.variant] ?? sprites.explosionTinted[0];
				const tintedFrames = variantBuckets?.[p.tintIdx] ?? variantBuckets?.[0];
				if (tintedFrames) {
					sprite =
						tintedFrames[
							Math.min(
								EXPLOSION_FRAME_COUNT - 1,
								Math.floor(prog * EXPLOSION_FRAME_COUNT),
							)
						];
				}
			} else if (p.kind === "poof") {
				const set = sprites.poofSets[p.tintIdx] ?? sprites.poofSets[0];
				if (set) {
					sprite =
						set[
							Math.min(
								GENERIC_FRAME_COUNT - 1,
								Math.floor(prog * GENERIC_FRAME_COUNT),
							)
						];
				}
			} else {
				const set = sprites.smokeSets[p.tintIdx] ?? sprites.smokeSets[0];
				if (set) {
					sprite =
						set[
							Math.min(
								GENERIC_FRAME_COUNT - 1,
								Math.floor(prog * GENERIC_FRAME_COUNT),
							)
						];
				}
				// Vanilla BaseAshSmokeParticle smooth pop-in scale ramp in early ticks
				sizeMult = clamp(prog * 14, 0.35, 1);
			}

			if (!sprite) continue;

			// 3D perspective projection centered on viewport epicenter
			const persp = PERSPECTIVE_FOCAL / Math.max(160, PERSPECTIVE_FOCAL - p.z);
			const drawSize = Math.max(2, Math.round(p.size * sizeMult * persp));
			const dx = Math.round(epiX + p.x * persp);
			const dy = Math.round(epiY + p.y * persp);
			const half = Math.round(drawSize / 2);

			// Viewport culling
			if (
				dx + half < 0 ||
				dx - half > fxW ||
				dy + half < 0 ||
				dy - half > fxH
			) {
				continue;
			}

			if (p.flipX || p.flipY || p.rot90 !== 0) {
				ctx.save();
				ctx.translate(dx, dy);
				if (p.rot90 !== 0) {
					ctx.rotate(p.rot90 * (Math.PI / 2));
				}
				if (p.flipX || p.flipY) {
					ctx.scale(p.flipX ? -1 : 1, p.flipY ? -1 : 1);
				}
				ctx.drawImage(sprite, -half, -half, drawSize, drawSize);
				ctx.restore();
			} else {
				ctx.drawImage(sprite, dx - half, dy - half, drawSize, drawSize);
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
			// Vanilla Minecraft explosion pitch randomization: (1.0 + (rand - rand) * 0.2) * 0.7 -> ~0.7–1.0
			src.playbackRate.value = 0.84 + (Math.random() - Math.random()) * 0.14;
			const gain = ctx.createGain();
			gain.gain.setValueAtTime(0.38, now);
			src.connect(gain).connect(ctx.destination);
			src.start(now);
			return;
		}

		try {
			const audio = new Audio(MC_EXPLODE_URLS[idx]);
			audio.volume = 0.38;
			void audio.play();
		} catch {
			// ignore
		}
	}

	function startPriming(
		fxW: number,
		fxH: number,
		isMobile: boolean,
		launchOrigin?: TntLaunchOrigin,
	): TntVisualState {
		sprites.ensureGenericSprites();
		sprites.schedulePrebuild(isMobile);
		emitterActive = false;
		emitterTick = 0;
		emitterTickAccum = 0;

		launchClipTop = launchOrigin?.clipTop ?? 60;
		launchStartX = launchOrigin?.startX ?? fxW * 0.28;
		launchStartY = launchOrigin?.startY ?? launchClipTop - 34 - fxH / 2;

		visual.phase = "priming";
		tntElapsed = 0;
		fuseTickAccum = 0;
		visual.flashWhite = true;
		visual.scale = 0.54;
		visual.posX = launchStartX;
		visual.posY = launchStartY;
		visual.rotX = -16;
		visual.rotY = -48;
		visual.rotZ = 22;
		visual.jitterX = 0;
		visual.jitterY = 0;
		visual.shadowOpacity = 0;
		visual.shadowScale = 0.36;
		visual.clipTop = launchClipTop;
		visual.blastFlashAlpha = 0;

		spawnIgnitionPuff(fxH, isMobile);
		playTntLaunchAndFuse(TNT_PRIME_DURATION);
		return { ...visual };
	}

	function triggerExplosion(
		fxW: number,
		fxH: number,
		isMobile: boolean,
		cardOrigins: readonly BlastCardOrigin[] = [],
	): TntVisualState {
		// Start vanilla 8-tick `HugeExplosionSeedParticle` emitter (tick 0 fires immediately)
		emitterActive = true;
		emitterTick = 1;
		emitterTickAccum = 0;
		emitHugeExplosionTick(0, fxW, fxH, isMobile);

		// Emit radial + card-block `POOF` & `SMOKE` immediately at detonation
		spawnRadialPoofAndSmoke(fxW, fxH, isMobile, cardOrigins);

		playTntExplosion();
		// Subtle tight epicenter core flash so crisp pixel sprites stay sharp and high-contrast
		visual.blastFlashAlpha = 0.28;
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
			if (!sprites.isReady()) {
				sprites.buildChunk(isMobile ? 2 : 4, isMobile);
			}
			tntElapsed += dt;
			const t = tntElapsed;
			const remaining = Math.max(0, TNT_PRIME_DURATION - t);
			const throwDur = 0.38;
			const bounceDur = 0.09;
			const landDur = throwDur + bounceDur;

			// Crisp vanilla TntRenderer white blink cadence + guaranteed pure-white flash right before boom
			visual.flashWhite = remaining < 0.085 || Math.floor(t / 0.125) % 2 === 0;
			visual.clipTop = launchClipTop;

			if (t < throwDur) {
				const p = t / throwDur;
				const easeScale = 1 - (1 - p) ** 2.2;
				// True parabolic projectile toss from upper-right behind top Tab bar into center:
				// constant horizontal glide + downward gravitational acceleration
				visual.posX = launchStartX * (1 - p);
				const fallProgress = 0.26 * p + 0.74 * p * p;
				visual.posY = launchStartY * (1 - fallProgress);
				visual.scale = 0.54 + 0.46 * easeScale;
				visual.rotX = -16 - 8 * easeScale;
				visual.rotY = -48 + 86 * easeScale;
				visual.rotZ = 22 * (1 - p) * (1 - p);
				visual.jitterX = 0;
				visual.jitterY = 0;
				visual.shadowOpacity = clamp((p - 0.35) / 0.65, 0, 1) * 0.52;
				visual.shadowScale = 0.36 + 0.64 * easeScale;
			} else if (t < landDur) {
				// Tiny crisp Minecraft voxel landing hop-settle
				const b = (t - throwDur) / bounceDur;
				visual.posX = 0;
				visual.posY = -Math.sin(b * Math.PI) * 14;
				visual.scale = 1;
				visual.rotX = -24;
				visual.rotY = 38 + b * 2;
				visual.rotZ = 0;
				visual.jitterX = 0;
				visual.jitterY = 0;
				visual.shadowOpacity = 0.56 - Math.sin(b * Math.PI) * 0.12;
				visual.shadowScale = 1 - Math.sin(b * Math.PI) * 0.08;
			} else {
				const fuseT = t - landDur;
				const fuseDur = TNT_PRIME_DURATION - landDur;
				const fuseProg = clamp(fuseT / fuseDur, 0, 1);
				visual.posX = 0;
				visual.posY = 0;
				visual.rotX = -24;
				visual.rotY = 40 + fuseT * 12;
				visual.rotZ = 0;
				// Exact vanilla TntRenderer swell curve: `1.0 + clamp(h)^4 * 0.30`
				const h = clamp((fuseProg - 0.08) / 0.92, 0, 1);
				const h2 = h * h;
				visual.scale = 1 + h2 * h2 * 0.3;
				visual.jitterX = 0;
				visual.jitterY = 0;
				visual.shadowOpacity = 0.56;
				visual.shadowScale = visual.scale;
			}

			// Exact vanilla 20 TPS fuse smoke once TNT has emerged below the top Tab bar
			fuseTickAccum += dt;
			while (fuseTickAccum >= MC_TICK_SEC) {
				fuseTickAccum -= MC_TICK_SEC;
				if (visual.posY + fxH / 2 > launchClipTop + 14) {
					spawnFuseSmoke();
				}
			}

			if (tntElapsed >= TNT_PRIME_DURATION) {
				params.onDetonate();
			}
			visualDirty = true;
		} else if (visual.phase === "exploding") {
			tntElapsed += dt;

			// Step vanilla 8-tick `HugeExplosionSeedParticle` emitter at 20 TPS (50ms per tick)
			if (emitterActive) {
				emitterTickAccum += dt;
				while (
					emitterTickAccum >= MC_TICK_SEC &&
					emitterTick < EMITTER_TOTAL_TICKS
				) {
					emitterTickAccum -= MC_TICK_SEC;
					emitHugeExplosionTick(emitterTick, fxW, fxH, isMobile);
					emitterTick++;
				}
				if (emitterTick >= EMITTER_TOTAL_TICKS) {
					emitterActive = false;
				}
			}

			if (visual.blastFlashAlpha > 0) {
				visual.blastFlashAlpha = Math.max(0, visual.blastFlashAlpha - dt * 5.8);
				visualDirty = true;
			}
			if (!emitterActive && tntElapsed > 0.6 && mcParticles.length === 0) {
				visual.phase = "idle";
				visual.blastFlashAlpha = 0;
				visualDirty = true;
			}
		}

		if (blastShakeActive) {
			blastShakeElapsed += dt;
			const decay = Math.exp(-blastShakeElapsed * 10.5);
			const amp = 11 * decay;
			if (amp < 0.25 || blastShakeElapsed > 0.36) {
				blastShakeActive = false;
				if (skyLayerEl) skyLayerEl.style.transform = "";
			} else if (skyLayerEl) {
				const sx = Math.sin(blastShakeElapsed * 82) * amp;
				const sy = Math.cos(blastShakeElapsed * 68 + 0.9) * amp * 0.85;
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
		sprites.cancelPrebuild();
		stopActiveFuseAudio();
		if (tntAudioCtx) {
			void tntAudioCtx.close();
			tntAudioCtx = null;
		}
	}

	return {
		visual,
		hasParticles: () => mcParticles.length > 0 || emitterActive,
		ensurePuffSprites: sprites.ensureGenericSprites,
		scheduleSpritePrebuild: sprites.schedulePrebuild,
		cancelSpritePrebuild: sprites.cancelPrebuild,
		preloadMcTntAudio,
		startPriming,
		triggerExplosion,
		stepFrame,
		dispose,
	};
}
