<script lang="ts">
	import { onDestroy, onMount } from "svelte";

	export let coverUrl: string | undefined = undefined;
	export let isPlaying = false;
	export let onAccentChange:
		| ((rgb: [number, number, number], pastelTextRgb: [number, number, number]) => void)
		| undefined = undefined;

	type RGB = [number, number, number];
	type Palette4 = [RGB, RGB, RGB, RGB];

	const DEFAULT_PALETTE: Palette4 = [
		[198, 96, 52],
		[48, 128, 118],
		[62, 92, 168],
		[156, 62, 98],
	];

	let canvasEl: HTMLCanvasElement | undefined;
	let rafId = 0;
	let lastCoverKey = "";
	let reducedMotion = false;

	// Current and target 4-color palettes for silky 1.4s cross-track color morphing
	let currentPalette: Palette4 = DEFAULT_PALETTE.map(
		(c) => [...c] as RGB,
	) as Palette4;
	let targetPalette: Palette4 = DEFAULT_PALETTE.map(
		(c) => [...c] as RGB,
	) as Palette4;

	function hashStringToPalette(seedStr: string): Palette4 {
		let h = 2166136261;
		for (let i = 0; i < seedStr.length; i++) {
			h ^= seedStr.charCodeAt(i);
			h = Math.imul(h, 16777619);
		}
		const baseHue = ((h >>> 0) % 360) / 360;
		const hues = [
			baseHue,
			(baseHue + 0.14) % 1,
			(baseHue + 0.48) % 1,
			(baseHue + 0.78) % 1,
		];
		return hues.map((hue, idx) =>
			hslToRgb(hue, 0.58 + (idx % 2) * 0.14, 0.34 + (idx % 3) * 0.06),
		) as Palette4;
	}

	function hslToRgb(h: number, s: number, l: number): RGB {
		const hue2rgb = (p: number, q: number, tRaw: number) => {
			let t = tRaw;
			if (t < 0) t += 1;
			if (t > 1) t -= 1;
			if (t < 1 / 6) return p + (q - p) * 6 * t;
			if (t < 1 / 2) return q;
			if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
			return p;
		};
		const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
		const p = 2 * l - q;
		return [
			Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
			Math.round(hue2rgb(p, q, h) * 255),
			Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
		];
	}

	function boostColor(r: number, g: number, b: number): RGB {
		const rn = r / 255;
		const gn = g / 255;
		const bn = b / 255;
		const max = Math.max(rn, gn, bn);
		const min = Math.min(rn, gn, bn);
		const d = max - min;
		let h = 0;
		const l = (max + min) / 2;
		const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
		if (d !== 0) {
			if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
			else if (max === gn) h = ((bn - rn) / d + 2) / 6;
			else h = ((rn - gn) / d + 4) / 6;
		}
		// Rich Apple Music / MeiloX saturation & balanced luminance for luminous white text
		const nextS = Math.min(0.86, Math.max(0.36, s * 1.38));
		const nextL = Math.min(0.46, Math.max(0.18, l * 0.92 + 0.04));
		return hslToRgb(h, nextS, nextL);
	}

	function extractPaletteFromImage(url: string): Promise<Palette4 | null> {
		return new Promise((resolve) => {
			const img = new Image();
			img.crossOrigin = "anonymous";
			img.decoding = "async";
			const timer = window.setTimeout(() => resolve(null), 3500);
			img.onload = () => {
				window.clearTimeout(timer);
				try {
					const sample = document.createElement("canvas");
					sample.width = 24;
					sample.height = 24;
					const sctx = sample.getContext("2d", { willReadFrequently: true });
					if (!sctx) {
						resolve(null);
						return;
					}
					sctx.drawImage(img, 0, 0, 24, 24);
					const { data } = sctx.getImageData(0, 0, 24, 24);
					const quads: Array<[number, number, number, number]> = [
						[0, 0, 0, 0],
						[0, 0, 0, 0],
						[0, 0, 0, 0],
						[0, 0, 0, 0],
					];
					for (let y = 0; y < 24; y++) {
						for (let x = 0; x < 24; x++) {
							const i = (y * 24 + x) * 4;
							const q = (y < 12 ? 0 : 2) + (x < 12 ? 0 : 1);
							quads[q][0] += data[i];
							quads[q][1] += data[i + 1];
							quads[q][2] += data[i + 2];
							quads[q][3] += 1;
						}
					}
					const pal = quads.map(([r, g, b, c]) => {
						const n = Math.max(1, c);
						return boostColor(r / n, g / n, b / n);
					}) as Palette4;
					resolve(pal);
				} catch {
					resolve(null);
				}
			};
			img.onerror = () => {
				window.clearTimeout(timer);
				resolve(null);
			};
			img.src = url;
		});
	}

	function rgbToPastelText([r, g, b]: RGB): RGB {
		const rn = r / 255;
		const gn = g / 255;
		const bn = b / 255;
		const max = Math.max(rn, gn, bn);
		const min = Math.min(rn, gn, bn);
		const d = max - min;
		let h = 0;
		const l = (max + min) / 2;
		const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
		if (d !== 0) {
			if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
			else if (max === gn) h = ((bn - rn) / d + 2) / 6;
			else h = ((rn - gn) / d + 4) / 6;
		}
		// Refined Now Playing `--rnp-accent-color-shade-2`: luminous pastel tint matching album hue
		return hslToRgb(h, Math.min(0.52, Math.max(0.22, s * 0.72)), 0.87);
	}

	async function updateCoverPalette(url: string | undefined) {
		const key = url || "";
		if (key === lastCoverKey) return;
		lastCoverKey = key;

		if (!key) {
			targetPalette = DEFAULT_PALETTE.map((c) => [...c] as RGB) as Palette4;
			onAccentChange?.(targetPalette[0], rgbToPastelText(targetPalette[0]));
			return;
		}

		// Set deterministic fallback immediately so there's zero stall
		const fallback = hashStringToPalette(key);
		const extracted = await extractPaletteFromImage(key);
		if (lastCoverKey !== key) return;
		targetPalette = extracted ?? fallback;
		onAccentChange?.(targetPalette[0], rgbToPastelText(targetPalette[0]));
	}

	$: if (typeof window !== "undefined") {
		void updateCoverPalette(coverUrl);
	}

	onMount(() => {
		const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
		reducedMotion = mql.matches;
		const onMql = () => {
			reducedMotion = mql.matches;
		};
		mql.addEventListener("change", onMql);

		const ctx = canvasEl?.getContext("2d");
		let phase = 0;
		let lastTs = performance.now();

		const render = (now: number) => {
			const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
			lastTs = now;

			// Smoothly morph palette colors across tracks
			const lerpRate = Math.min(1, dt * 2.4);
			for (let i = 0; i < 4; i++) {
				for (let c = 0; c < 3; c++) {
					currentPalette[i][c] +=
						(targetPalette[i][c] - currentPalette[i][c]) * lerpRate;
				}
			}

			// Fluid motion speeds up subtly when playing, slows gracefully when paused
			const speed = reducedMotion ? 0 : isPlaying ? 0.36 : 0.11;
			phase += dt * speed;

			if (ctx && canvasEl) {
				const w = canvasEl.width;
				const h = canvasEl.height;

				// Deep tinted base canvas
				ctx.globalCompositeOperation = "source-over";
				ctx.fillStyle = `rgb(${Math.round(currentPalette[0][0] * 0.22 + 8)}, ${Math.round(currentPalette[0][1] * 0.22 + 9)}, ${Math.round(currentPalette[0][2] * 0.22 + 14)})`;
				ctx.fillRect(0, 0, w, h);

				// 4 organic drifting fluid mesh blobs
				const blobs = [
					{
						x: w * (0.26 + Math.sin(phase * 0.9) * 0.19),
						y: h * (0.28 + Math.cos(phase * 0.72) * 0.18),
						r: Math.max(w, h) * 0.72,
						c: currentPalette[0],
						a: 0.92,
					},
					{
						x: w * (0.76 + Math.cos(phase * 0.82 + 1.1) * 0.2),
						y: h * (0.34 + Math.sin(phase * 0.65 + 0.6) * 0.22),
						r: Math.max(w, h) * 0.68,
						c: currentPalette[1],
						a: 0.85,
					},
					{
						x: w * (0.64 + Math.sin(phase * 0.68 + 2.4) * 0.22),
						y: h * (0.78 + Math.cos(phase * 0.78 + 1.8) * 0.16),
						r: Math.max(w, h) * 0.74,
						c: currentPalette[2],
						a: 0.86,
					},
					{
						x: w * (0.24 + Math.cos(phase * 0.76 + 3.6) * 0.18),
						y: h * (0.76 + Math.sin(phase * 0.88 + 2.9) * 0.18),
						r: Math.max(w, h) * 0.66,
						c: currentPalette[3],
						a: 0.82,
					},
				];

				ctx.globalCompositeOperation = "screen";
				for (const b of blobs) {
					const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
					const rr = Math.round(b.c[0]);
					const gg = Math.round(b.c[1]);
					const bb = Math.round(b.c[2]);
					grad.addColorStop(0, `rgba(${rr}, ${gg}, ${bb}, ${b.a})`);
					grad.addColorStop(0.52, `rgba(${rr}, ${gg}, ${bb}, ${b.a * 0.42})`);
					grad.addColorStop(1, `rgba(${rr}, ${gg}, ${bb}, 0)`);
					ctx.fillStyle = grad;
					ctx.fillRect(0, 0, w, h);
				}
			}

			rafId = requestAnimationFrame(render);
		};

		rafId = requestAnimationFrame(render);

		return () => {
			mql.removeEventListener("change", onMql);
			cancelAnimationFrame(rafId);
		};
	});

	onDestroy(() => {
		if (rafId) cancelAnimationFrame(rafId);
	});
</script>

<div aria-hidden="true" class="ml-fluid-root fixed inset-0 z-0 overflow-hidden pointer-events-none">
	<!-- Low-res hardware-upscaled Fluid Mesh Canvas -->
	<canvas
		bind:this={canvasEl}
		width="240"
		height="240"
		class="ml-fluid-canvas w-full h-full object-cover"
	></canvas>

	<!-- Subtle album-art texture veil for extra organic warmth -->
	{#if coverUrl}
		{#key coverUrl}
			<img
				src={coverUrl}
				alt=""
				class="ml-fluid-veil absolute inset-0 w-full h-full object-cover"
			/>
		{/key}
	{/if}

	<!-- Atmospheric Vignette Scrim -->
	<div class="ml-fluid-scrim absolute inset-0"></div>

	<!-- Anti-banding subtle film grain -->
	<div class="ml-fluid-grain absolute inset-0"></div>
</div>

<style>
	.ml-fluid-root {
		background: #090a10;
	}

	.ml-fluid-canvas {
		filter: blur(44px) saturate(1.45) contrast(1.06);
		transform: scale(1.22);
		will-change: transform;
	}

	.ml-fluid-veil {
		opacity: 0.24;
		filter: blur(96px) saturate(1.85);
		transform: scale(1.3);
		mix-blend-mode: soft-light;
		animation: mlVeilFade 0.9s ease both;
	}

	@keyframes mlVeilFade {
		from {
			opacity: 0;
		}
		to {
			opacity: 0.24;
		}
	}

	.ml-fluid-scrim {
		background:
			radial-gradient(
				ellipse 80% 70% at 30% 45%,
				rgba(8, 9, 14, 0.16) 0%,
				rgba(8, 9, 14, 0.56) 100%
			),
			linear-gradient(
				to bottom,
				rgba(8, 9, 14, 0.36) 0%,
				rgba(8, 9, 14, 0.14) 45%,
				rgba(8, 9, 14, 0.48) 100%
			);
	}

	.ml-fluid-grain {
		opacity: 0.035;
		background-image: radial-gradient(rgba(255, 255, 255, 0.9) 0.5px, transparent 0.5px);
		background-size: 4px 4px;
	}
</style>
