import { clamp, mulberry32 } from "./helpers";

/**
 * Authentic Minecraft Java Edition vanilla particle sprite generator.
 *
 * Recreates the exact pixel-art grammar of:
 * 1. `explosion_0.png` .. `explosion_15.png` (32×32, 16 frames, binary alpha cutout)
 *    - Frame 0–1: compact blazing bright cauliflower core
 *    - Frame 2–5: full-volume bulbous cloud with directional top-left shading & dark undersides
 *    - Frame 6–10: iconic Minecraft cellular / swiss-cheese hollowing into a ragged pixel ring
 *    - Frame 11–15: detached chunky pixel smoke crumbs shrinking & dissipating cleanly
 *    - Pre-tinted into discrete vanilla grayscale multiplier buckets (`rCol = gCol = bCol` in [0.40, 1.00])
 *      matching `HugeExplosionParticle`: `float f = this.random.nextFloat() * 0.6F + 0.4F`.
 * 2. `generic_7.png` .. `generic_0.png` (8×8, 8 frames, played 7 -> 0)
 *    - Used by both `ExplodeParticle` (`minecraft:poof`, tint 0.70–1.00) and
 *      `SmokeParticle` (`minecraft:smoke`, dark charcoal tint 0.08–0.32).
 */

export const EXPLOSION_FRAME_COUNT = 16;
export const GENERIC_FRAME_COUNT = 8;

/** Vanilla `HugeExplosionParticle` grayscale tint buckets: `rand * 0.6 + 0.4` */
export const EXPLOSION_TINT_LEVELS: readonly number[] = [
	0.44, 0.56, 0.68, 0.8, 0.91, 1.0,
];

/** Vanilla `ExplodeParticle` (`poof`) grayscale tint buckets: `rand * 0.3 + 0.7` */
export const POOF_TINT_LEVELS: readonly number[] = [0.72, 0.82, 0.91, 1.0];

/** Vanilla `SmokeParticle` (`smoke`) dark charcoal tint buckets: `rand * 0.3` (clamped visible) */
export const SMOKE_TINT_LEVELS: readonly number[] = [0.12, 0.2, 0.28, 0.36];

/**
 * Faithful 8×8 pixel masks modeled after vanilla `generic_7.png` down to `generic_0.png`.
 * Characters encode subtle internal shading (`#` bright core, `+` mid, `.` edge shadow, ` ` transparent).
 * Played in order index 0 (`generic_7`, largest) -> index 7 (`generic_0`, 1×1 speck).
 */
const GENERIC_PUFF_MASKS: readonly (readonly string[])[] = [
	// generic_7: chunky irregular 8×8 puff
	[
		" .+##+. ",
		".######+",
		"+######+",
		"#######.",
		"+######.",
		".#####+.",
		" .++##. ",
		"  ....  ",
	],
	// generic_6: 7×7 slightly notched puff
	[
		"  .##+  ",
		" +####+ ",
		".######.",
		"+#####+.",
		".#####. ",
		" .+###. ",
		"  .++.  ",
		"        ",
	],
	// generic_5: 6×6 irregular puff
	[
		"  .##.  ",
		" +####. ",
		".#####+ ",
		".####+. ",
		" .+##.  ",
		"  ...   ",
		"        ",
		"        ",
	],
	// generic_4: 5×5 chunky cloud
	[
		"        ",
		"  +##.  ",
		" +###+. ",
		" +###.  ",
		"  .++.  ",
		"        ",
		"        ",
		"        ",
	],
	// generic_3: 4×4 pixel cluster
	[
		"        ",
		"  .##.  ",
		" .###+  ",
		"  +##.  ",
		"   ..   ",
		"        ",
		"        ",
		"        ",
	],
	// generic_2: 3×3 cross/diamond puff
	[
		"        ",
		"        ",
		"   #+   ",
		"  +##.  ",
		"   +.   ",
		"        ",
		"        ",
		"        ",
	],
	// generic_1: 2×2 small square speck
	[
		"        ",
		"        ",
		"        ",
		"   #+   ",
		"   +.   ",
		"        ",
		"        ",
		"        ",
	],
	// generic_0: 1×1 crisp single pixel
	[
		"        ",
		"        ",
		"        ",
		"   #    ",
		"        ",
		"        ",
		"        ",
		"        ",
	],
];

interface CloudLobe {
	x: number;
	y: number;
	r: number;
	/** Slight organic stretch so puffs aren't uniform circles */
	aspectX: number;
	aspectY: number;
}

interface BreakupCavity {
	x: number;
	y: number;
	r: number;
	aspectX: number;
	aspectY: number;
	startFrame: number;
	growRate: number;
}

interface VariantSeed {
	lobes: CloudLobe[];
	cavities: BreakupCavity[];
	pixelDither: Float32Array;
	cellNoise: Float32Array;
}

export interface MinecraftSpriteAtlas {
	/** [variantIndex][tintIndex][frameIndex 0..15] -> 32×32 canvas */
	readonly explosionTinted: HTMLCanvasElement[][][];
	/** [tintIndex][frameIndex 0..7] -> 8×8 canvas (`generic_7` -> `generic_0`) */
	readonly poofSets: HTMLCanvasElement[][];
	/** [tintIndex][frameIndex 0..7] -> 8×8 canvas (`generic_7` -> `generic_0`) */
	readonly smokeSets: HTMLCanvasElement[][];
	readonly isReady: () => boolean;
	ensureGenericSprites: () => void;
	buildChunk: (maxFrames: number, isMobile: boolean) => boolean;
	schedulePrebuild: (isMobile: boolean) => void;
	cancelPrebuild: () => void;
}

function buildGenericSet(tint: number): HTMLCanvasElement[] {
	const bright = Math.round(clamp(tint * 255, 18, 255));
	const mid = Math.round(clamp(tint * 232, 14, 242));
	const edge = Math.round(clamp(tint * 194, 10, 214));

	const colBright = `rgb(${bright},${bright},${bright})`;
	const colMid = `rgb(${mid},${mid},${mid})`;
	const colEdge = `rgb(${edge},${edge},${edge})`;

	return GENERIC_PUFF_MASKS.map((mask) => {
		const c = document.createElement("canvas");
		c.width = 8;
		c.height = 8;
		const ctx = c.getContext("2d");
		if (!ctx) return c;

		for (let y = 0; y < 8; y++) {
			const row = mask[y];
			for (let x = 0; x < 8; x++) {
				const ch = row[x];
				if (ch === " ") continue;
				ctx.fillStyle = ch === "#" ? colBright : ch === "+" ? colMid : colEdge;
				ctx.fillRect(x, y, 1, 1);
			}
		}
		return c;
	});
}

function createVariantSeed(variant: number): VariantSeed {
	const rand = mulberry32(310957 + variant * 15461);

	// 8 asymmetric, organically clustered cauliflower cloud puffs (irregular silhouette, never a uniform ring!)
	const lobes: CloudLobe[] = [
		// 2 off-center body puffs
		{
			x: (rand() - 0.5) * 0.28,
			y: (rand() - 0.5) * 0.28,
			r: 0.42 + rand() * 0.12,
			aspectX: 0.9 + rand() * 0.24,
			aspectY: 0.9 + rand() * 0.24,
		},
		{
			x: (rand() - 0.5) * 0.36,
			y: (rand() - 0.5) * 0.36,
			r: 0.36 + rand() * 0.14,
			aspectX: 0.88 + rand() * 0.26,
			aspectY: 0.88 + rand() * 0.26,
		},
	];
	// 6 uneven outer billows with jagged angle jitter & varied protrusion distances
	const baseAng = rand() * Math.PI * 2;
	for (let i = 0; i < 6; i++) {
		const ang = baseAng + (i / 6) * Math.PI * 2 + (rand() - 0.5) * 0.65;
		const dist = 0.28 + rand() * 0.34;
		lobes.push({
			x: Math.cos(ang) * dist,
			y: Math.sin(ang) * dist,
			r: 0.28 + rand() * 0.22,
			aspectX: 0.85 + rand() * 0.32,
			aspectY: 0.85 + rand() * 0.32,
		});
	}

	// Asymmetric, staggered breakup cavities (NO single dead-center donut hole!)
	// Multiple off-center rifts & perimeter bites tear the cloud into ragged Minecraft smoke wisps.
	const cavities: BreakupCavity[] = [];
	const riftBaseAng = rand() * Math.PI * 2;
	for (let i = 0; i < 9; i++) {
		const ang = riftBaseAng + (i / 9) * Math.PI * 2 + (rand() - 0.5) * 0.55;
		// Mix of off-center interior tears (0.16..0.44) and edge notches (0.48..0.78)
		const dist = i < 4 ? 0.16 + rand() * 0.28 : 0.46 + rand() * 0.32;
		cavities.push({
			x: Math.cos(ang) * dist,
			y: Math.sin(ang) * dist,
			r: 0.11 + rand() * 0.11,
			aspectX: 0.72 + rand() * 0.56,
			aspectY: 0.72 + rand() * 0.56,
			startFrame: i < 2 ? 5.6 + rand() * 1.2 : 6.6 + rand() * 3.8,
			growRate: 0.036 + rand() * 0.026,
		});
	}

	const pixelDither = new Float32Array(32 * 32);
	const rawNoise = new Float32Array(32 * 32);
	for (let i = 0; i < 32 * 32; i++) {
		pixelDither[i] = rand();
		rawNoise[i] = rand();
	}

	// Multi-scale chunky Minecraft pixel noise (4×4 + 2×2 + 1×1) for organic jagged wisps
	const cellNoise = new Float32Array(32 * 32);
	for (let y = 0; y < 32; y++) {
		for (let x = 0; x < 32; x++) {
			const c4 = rawNoise[(y >> 2) * 4 * 32 + (x >> 2) * 4];
			const c2 = rawNoise[(y >> 1) * 2 * 32 + (x >> 1) * 2];
			const fine = rawNoise[y * 32 + x];
			cellNoise[y * 32 + x] = c4 * 0.44 + c2 * 0.38 + fine * 0.18;
		}
	}

	return { lobes, cavities, pixelDither, cellNoise };
}

/**
 * Generates one neutral-grayscale 32×32 luminance grid (0 = transparent, 1..255 = opaque gray).
 * Keeping a pure grayscale base lets us stamp exact `rCol = gCol = bCol` tint variants cleanly.
 */
function rasterizeExplosionFrame(seed: VariantSeed, frame: number): Uint8Array {
	const out = new Uint8Array(32 * 32);
	const { lobes, cavities, pixelDither, cellNoise } = seed;
	const t = frame / (EXPLOSION_FRAME_COUNT - 1);

	// Frame-by-frame silhouette scale: explosive burst on frames 0–2, full puff 3–7, slight drift 8–15
	const cloudScale =
		frame === 0
			? 0.44
			: frame === 1
				? 0.74
				: frame === 2
					? 0.91
					: frame <= 6
						? 0.96 + (frame - 3) * 0.022
						: 1.03 + (frame - 6) * 0.012;

	// Progressive erosion stretched cleanly across frames 5..15 down to final 1–2px smoke crumbs
	const erodeCutoff =
		frame < 5
			? -0.18
			: frame < 11
				? (frame - 4.5) * 0.052
				: 0.338 + (frame - 10.5) * 0.062;

	// Neutral base brightness before per-particle rCol/gCol/bCol tinting
	const baseLum =
		frame === 0
			? 246
			: frame === 1
				? 238
				: frame <= 4
					? 226 - (frame - 2) * 10
					: frame <= 9
						? 198 - (frame - 5) * 10
						: Math.max(114, 152 - (frame - 10) * 8);

	const lobeSpread = 1 + t * 0.3;
	const densityBuf = new Float32Array(32 * 32);
	const lobeLightBuf = new Float32Array(32 * 32);
	const maskBuf = new Uint8Array(32 * 32);
	const cavityRimBuf = new Float32Array(32 * 32);

	// Pass 1: Evaluate asymmetric cauliflower puff density + staggered off-center breakup rifts
	for (let py = 0; py < 32; py++) {
		for (let px = 0; px < 32; px++) {
			const idx = py * 32 + px;
			const nx = (px - 15.5) / (14.4 * cloudScale);
			const ny = (py - 15.5) / (14.4 * cloudScale);
			const distC = Math.hypot(nx, ny);
			if (distC > 1.12) continue;

			let field = 0;
			let maxSingleLobe = 0;
			let bestLobeLight = 0;
			for (let l = 0; l < lobes.length; l++) {
				const lb = lobes[l];
				const dx = (nx - lb.x * lobeSpread) / lb.aspectX;
				const dy = (ny - lb.y * lobeSpread) / lb.aspectY;
				const d2 = dx * dx + dy * dy;
				const r2 = lb.r * lb.r;
				if (d2 < r2 * 1.85) {
					const contrib = Math.max(0, 1 - d2 / (r2 * 1.48));
					field += contrib;
					if (contrib > maxSingleLobe) {
						maxSingleLobe = contrib;
						// Per-lobe top-left directional pillow light (gives distinct chunky pixel bumps!)
						const invR = 1 / Math.max(0.15, lb.r);
						bestLobeLight = (-dx * 0.58 - dy * 0.68) * invR;
					}
				}
			}

			// Evaluate irregular off-center breakup rifts (no single circular donut hole!)
			let cavityCut = 0;
			let rimProximity = 0;
			if (frame >= 6) {
				for (let c = 0; c < cavities.length; c++) {
					const cav = cavities[c];
					if (frame < cav.startFrame) continue;
					const ageF = frame - cav.startFrame;
					const rad = cav.r + ageF * cav.growRate;
					const cdx = (nx - cav.x * (1 + t * 0.22)) / cav.aspectX;
					const cdy = (ny - cav.y * (1 + t * 0.22)) / cav.aspectY;
					const d = Math.hypot(cdx, cdy);
					if (d < rad) {
						cavityCut = Math.max(cavityCut, (1 - d / rad) * 1.65 + 0.18);
					} else if (d < rad + 0.22) {
						rimProximity = Math.max(rimProximity, 1 - (d - rad) / 0.22);
					}
				}
			}

			// Blocky multi-scale turbulence creates jagged pixelated breakup wisps
			const cappedField = Math.min(1.5, field);
			const blockNoise = cellNoise[idx];
			const density =
				cappedField * 0.44 +
				maxSingleLobe * 0.56 +
				(blockNoise - 0.5) * (frame >= 6 ? 0.54 : 0.28) -
				cavityCut;

			const threshold = 0.34 + erodeCutoff;
			if (density >= threshold) {
				maskBuf[idx] = 1;
				densityBuf[idx] = density - threshold;
				lobeLightBuf[idx] = clamp(bestLobeLight, -1.2, 1.2);
				cavityRimBuf[idx] = rimProximity;
			}
		}
	}

	// Pass 2: Classic Minecraft pixel-art shading (chunky per-lobe highlights, dark creases, quantized bands)
	for (let py = 0; py < 32; py++) {
		for (let px = 0; px < 32; px++) {
			const idx = py * 32 + px;
			if (!maskBuf[idx]) continue;

			const nx = (px - 15.5) / (14.4 * cloudScale);
			const ny = (py - 15.5) / (14.4 * cloudScale);

			const hasUp = py > 0 && maskBuf[idx - 32] === 1;
			const hasDown = py < 31 && maskBuf[idx + 32] === 1;
			const hasLeft = px > 0 && maskBuf[idx - 1] === 1;
			const hasRight = px < 31 && maskBuf[idx + 1] === 1;
			const isOuterEdge = !hasUp || !hasDown || !hasLeft || !hasRight;
			const isBottomRightEdge = (!hasDown || !hasRight) && isOuterEdge;
			const isTopLeftEdge = (!hasUp || !hasLeft) && isOuterEdge;

			// Combine global cloud lighting + per-lobe pillow bump shading
			const globalLight = (-nx * 0.45 - ny * 0.55) * 26;
			const pillowLight = lobeLightBuf[idx] * 26;
			const volumeLift = clamp(densityBuf[idx] * 48, -14, 28);
			const cavityDarken = cavityRimBuf[idx] * 34;
			const edgeContrast = isBottomRightEdge
				? -42
				: isTopLeftEdge
					? frame <= 2
						? 12
						: -10
					: 0;

			// Subtle 2×2 Bayer checkerboard + grain for authentic Minecraft pixel texture
			const bayer = (((px & 1) ^ (py & 1)) - 0.5) * 14;
			const grain = (pixelDither[idx] - 0.5) * 22;

			const rawLum = clamp(
				baseLum +
					globalLight +
					pillowLight +
					volumeLift -
					cavityDarken +
					edgeContrast +
					bayer +
					grain,
				frame <= 1 ? 156 : 64,
				255,
			);
			const qLum = clamp(Math.round(rawLum / 16) * 16, 64, 255);
			out[idx] = qLum;
		}
	}

	return out;
}

function createTintedCanvasFromGrayscale(
	gray: Uint8Array,
	tint: number,
): HTMLCanvasElement {
	const canvas = document.createElement("canvas");
	canvas.width = 32;
	canvas.height = 32;
	const ctx = canvas.getContext("2d");
	if (!ctx) return canvas;

	const img = ctx.createImageData(32, 32);
	const data = img.data;
	for (let i = 0; i < 32 * 32; i++) {
		const lum = gray[i];
		if (lum === 0) continue;
		const v = clamp(Math.round(lum * tint), 28, 255);
		const o = i * 4;
		data[o] = v;
		data[o + 1] = v;
		data[o + 2] = v;
		data[o + 3] = 255;
	}
	ctx.putImageData(img, 0, 0);
	return canvas;
}

export function createMinecraftSpriteAtlas(): MinecraftSpriteAtlas {
	const explosionTinted: HTMLCanvasElement[][][] = [];
	const poofSets: HTMLCanvasElement[][] = [];
	const smokeSets: HTMLCanvasElement[][] = [];

	let buildDone = false;
	let idleId: number | null = null;
	let nextVariant = 0;
	let nextFrame = 0;
	let seedCache: VariantSeed | null = null;

	function ensureGenericSprites(): void {
		if (typeof document === "undefined" || poofSets.length > 0) return;
		for (const tint of POOF_TINT_LEVELS) {
			poofSets.push(buildGenericSet(tint));
		}
		for (const tint of SMOKE_TINT_LEVELS) {
			smokeSets.push(buildGenericSet(tint));
		}
	}

	function buildChunk(maxFrames: number, isMobile: boolean): boolean {
		if (typeof document === "undefined" || buildDone) return true;
		ensureGenericSprites();

		// 2 variants on desktop (× 4 flips = 8 distinct silhouettes), 1 variant on mobile
		const targetVariants = isMobile ? 1 : 2;
		let built = 0;

		while (nextVariant < targetVariants && built < maxFrames) {
			if (nextFrame === 0 || !seedCache) {
				seedCache = createVariantSeed(nextVariant);
				explosionTinted[nextVariant] = EXPLOSION_TINT_LEVELS.map(() => []);
			}

			const gray = rasterizeExplosionFrame(seedCache, nextFrame);
			const variantBuckets = explosionTinted[nextVariant];
			for (let tIdx = 0; tIdx < EXPLOSION_TINT_LEVELS.length; tIdx++) {
				variantBuckets[tIdx].push(
					createTintedCanvasFromGrayscale(gray, EXPLOSION_TINT_LEVELS[tIdx]),
				);
			}

			nextFrame++;
			built++;

			if (nextFrame >= EXPLOSION_FRAME_COUNT) {
				nextFrame = 0;
				nextVariant++;
			}
		}

		if (nextVariant >= targetVariants) {
			buildDone = true;
			seedCache = null;
			return true;
		}
		return false;
	}

	function schedulePrebuild(isMobile: boolean): void {
		if (buildDone || idleId !== null || typeof window === "undefined") return;
		const runChunk = () => {
			idleId = null;
			const done = buildChunk(isMobile ? 2 : 4, isMobile);
			if (!done) schedulePrebuild(isMobile);
		};
		if (typeof window.requestIdleCallback === "function") {
			idleId = window.requestIdleCallback(runChunk, { timeout: 220 });
		} else {
			idleId = setTimeout(runChunk, 32) as unknown as number;
		}
	}

	function cancelPrebuild(): void {
		if (idleId === null || typeof window === "undefined") return;
		if (typeof window.cancelIdleCallback === "function") {
			window.cancelIdleCallback(idleId);
		} else {
			clearTimeout(idleId);
		}
		idleId = null;
	}

	return {
		explosionTinted,
		poofSets,
		smokeSets,
		isReady: () => buildDone,
		ensureGenericSprites,
		buildChunk,
		schedulePrebuild,
		cancelPrebuild,
	};
}
