<script lang="ts">
import QRCode from "qrcode";
import { onMount } from "svelte";
import Icon from "@/components/common/Icon.svelte";
import I18nKey from "../../i18n/i18nKey";
import { i18n } from "../../i18n/translation";

export let title: string;
export let author: string;
export let description = "";
export let pubDate: string;
export let coverImage: string | null = null;
export let url: string;
export let siteTitle: string;
export let avatar: string | null = null;

type PosterTheme = "dark" | "light";

let showModal = false;
let modalOpen = false;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let posterImage: string | null = null;
let generating = false;
let posterTheme: PosterTheme = "dark";
let cachedPosters: Partial<Record<PosterTheme, string>> = {};
let copied = false;

const PALETTES = {
	dark: {
		bg: "#161412",
		bgTransparent: "rgba(22, 20, 18, 0)",
		surface: "#1f1c19",
		ink: "#f4f0ea",
		inkSecondary: "#b5aca3",
		inkMuted: "#847b72",
		accent: "#ee7c37",
		accentSoft: "rgba(238, 124, 55, 0.16)",
		accentZero: "rgba(238, 124, 55, 0)",
		sageSoft: "rgba(82, 191, 166, 0.14)",
		sageZero: "rgba(82, 191, 166, 0)",
		border: "rgba(240, 236, 230, 0.1)",
		badgeBg: "rgba(22, 20, 18, 0.72)",
		badgeBorder: "rgba(240, 236, 230, 0.18)",
		qrBg: "#ffffff",
		qrDark: "#161412",
	},
	light: {
		bg: "#faf8f5",
		bgTransparent: "rgba(250, 248, 245, 0)",
		surface: "#ffffff",
		ink: "#1c1917",
		inkSecondary: "#544d47",
		inkMuted: "#7f766d",
		accent: "#df6c27",
		accentSoft: "rgba(238, 124, 55, 0.14)",
		accentZero: "rgba(238, 124, 55, 0)",
		sageSoft: "rgba(47, 150, 128, 0.12)",
		sageZero: "rgba(47, 150, 128, 0)",
		border: "rgba(28, 25, 23, 0.1)",
		badgeBg: "rgba(250, 248, 245, 0.86)",
		badgeBorder: "rgba(28, 25, 23, 0.12)",
		qrBg: "#ffffff",
		qrDark: "#1c1917",
	},
} as const;

function detectSiteTheme(): PosterTheme {
	if (typeof document === "undefined") return "dark";
	return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

onMount(() => {
	posterTheme = detectSiteTheme();
});

function loadImage(src: string): Promise<HTMLImageElement | null> {
	return new Promise((resolve) => {
		if (src.startsWith("data:")) {
			const img = new Image();
			img.onload = () => resolve(img);
			img.onerror = () => resolve(null);
			img.src = src;
			return;
		}

		const tryProxy = (targetSrc: string) => {
			if (targetSrc.includes("images.weserv.nl")) {
				resolve(null);
				return;
			}
			const proxyUrl = `https://images.weserv.nl/?url=${encodeURIComponent(targetSrc)}&output=png`;
			const proxyImg = new Image();
			proxyImg.crossOrigin = "anonymous";
			proxyImg.onload = () => resolve(proxyImg);
			proxyImg.onerror = () => resolve(null);
			proxyImg.src = proxyUrl;
		};

		const img = new Image();
		img.crossOrigin = "anonymous";
		img.onload = () => {
			try {
				const testCanvas = document.createElement("canvas");
				testCanvas.width = 1;
				testCanvas.height = 1;
				const testCtx = testCanvas.getContext("2d");
				if (testCtx) {
					testCtx.drawImage(img, 0, 0);
					testCanvas.toDataURL();
				}
				resolve(img);
			} catch {
				tryProxy(src);
			}
		};
		img.onerror = () => tryProxy(src);
		img.src = src;
	});
}

function getLines(
	ctx: CanvasRenderingContext2D,
	text: string,
	maxWidth: number,
): string[] {
	const chars = Array.from(text);
	const lines: string[] = [];
	let currentLine = "";

	for (let i = 0; i < chars.length; i++) {
		const char = chars[i];
		if (char === "\n") {
			lines.push(currentLine);
			currentLine = "";
			continue;
		}
		const testLine = currentLine + char;
		if (ctx.measureText(testLine).width <= maxWidth || !currentLine) {
			currentLine = testLine;
		} else {
			lines.push(currentLine);
			currentLine = char;
		}
	}
	if (currentLine) {
		lines.push(currentLine);
	}
	return lines;
}

function drawRoundedRect(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	width: number,
	height: number,
	radius: number,
) {
	const r = Math.min(radius, width / 2, height / 2);
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.lineTo(x + width - r, y);
	ctx.quadraticCurveTo(x + width, y, x + width, y + r);
	ctx.lineTo(x + width, y + height - r);
	ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
	ctx.lineTo(x + r, y + height);
	ctx.quadraticCurveTo(x, y + height, x, y + height - r);
	ctx.lineTo(x, y + r);
	ctx.quadraticCurveTo(x, y, x + r, y);
	ctx.closePath();
}

function formatDisplayDate(raw: string): string {
	try {
		const d = new Date(raw);
		if (!Number.isNaN(d.getTime())) {
			const y = d.getFullYear();
			const m = String(d.getMonth() + 1).padStart(2, "0");
			const day = String(d.getDate()).padStart(2, "0");
			return `${y}.${m}.${day}`;
		}
	} catch {
		// ignore
	}
	return raw.replace(/-/g, ".");
}

function formatHost(rawUrl: string): string {
	try {
		const parsed = new URL(rawUrl);
		return parsed.host;
	} catch {
		return "";
	}
}

async function openAndGenerate() {
	if (closeTimer) {
		clearTimeout(closeTimer);
		closeTimer = null;
	}
	posterTheme = detectSiteTheme();
	showModal = true;
	modalOpen = false;
	requestAnimationFrame(() => {
		requestAnimationFrame(() => {
			if (showModal) {
				modalOpen = true;
			}
		});
	});
	await renderPoster(posterTheme);
}

async function togglePosterTheme() {
	const next: PosterTheme = posterTheme === "dark" ? "light" : "dark";
	posterTheme = next;
	await renderPoster(next);
}

async function renderPoster(theme: PosterTheme) {
	if (cachedPosters[theme]) {
		posterImage = cachedPosters[theme]!;
		generating = false;
		return;
	}

	generating = true;
	posterImage = null;

	try {
		if (typeof document !== "undefined" && document.fonts?.ready) {
			await Promise.race([
				document.fonts.ready,
				new Promise((r) => setTimeout(r, 800)),
			]);
		}

		const palette = PALETTES[theme];
		const scale = 2;
		const width = 440 * scale;
		const padding = 28 * scale;
		const contentWidth = width - padding * 2;

		const displayFont = '"Azonix", "GoogleSans", "MiSans VF", "MiSans", sans-serif';
		const bodyFont = '"GoogleSans", "MiSans VF", "MiSans", system-ui, sans-serif';
		const monoFont = '"JetBrains Mono Variable", ui-monospace, monospace';

		// 1. Load resources
		const qrCodeUrl = await QRCode.toDataURL(url, {
			margin: 1,
			width: 120 * scale,
			color: { dark: palette.qrDark, light: palette.qrBg },
		});
		const isSvg = (src: string) =>
			src.startsWith("data:image/svg") || /\.svg(?:[?#]|$)/i.test(src);
		const posterCoverImage =
			coverImage && !isSvg(coverImage) ? coverImage : null;

		const [qrImg, coverImg, avatarImg] = await Promise.all([
			loadImage(qrCodeUrl),
			posterCoverImage ? loadImage(posterCoverImage) : Promise.resolve(null),
			avatar ? loadImage(avatar) : Promise.resolve(null),
		]);

		// 2. Measure layout
		const canvas = document.createElement("canvas");
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("Canvas context not available");
		canvas.width = width;
		canvas.height = 1200 * scale;

		const coverHeight = (coverImg ? 220 : 148) * scale;
		let totalH = coverHeight + 20 * scale;

		// Date pill row
		totalH += 26 * scale + 14 * scale;

		// Title
		ctx.font = `700 ${23 * scale}px ${displayFont}`;
		const titleLines = getLines(ctx, title, contentWidth).slice(0, 4);
		const titleLineHeight = 32 * scale;
		totalH += titleLines.length * titleLineHeight + 14 * scale;

		// Description
		const cleanDesc =
			description && description.trim() !== title.trim()
				? description.trim()
				: "";
		let descLines: string[] = [];
		const descLineHeight = 23 * scale;
		if (cleanDesc) {
			ctx.font = `400 ${13.5 * scale}px ${bodyFont}`;
			descLines = getLines(ctx, cleanDesc, contentWidth - 16 * scale).slice(0, 4);
			totalH += descLines.length * descLineHeight + 22 * scale;
		} else {
			totalH += 10 * scale;
		}

		// Divider + Footer
		totalH += 22 * scale;
		const footerHeight = 68 * scale;
		totalH += footerHeight + padding;

		// 3. Resize canvas
		canvas.height = Math.ceil(totalH);

		// 4. Base background
		ctx.fillStyle = palette.bg;
		ctx.fillRect(0, 0, canvas.width, canvas.height);

		// Subtle ambient gradients matching Tea House palette
		const glowTopLeft = ctx.createRadialGradient(
			width * 0.18,
			0,
			0,
			width * 0.18,
			0,
			width * 0.85,
		);
		glowTopLeft.addColorStop(0, palette.accentSoft);
		glowTopLeft.addColorStop(1, palette.accentZero);
		ctx.fillStyle = glowTopLeft;
		ctx.fillRect(0, 0, canvas.width, canvas.height);

		const glowBottomRight = ctx.createRadialGradient(
			width * 0.88,
			canvas.height * 0.92,
			0,
			width * 0.88,
			canvas.height * 0.92,
			width * 0.72,
		);
		glowBottomRight.addColorStop(0, palette.sageSoft);
		glowBottomRight.addColorStop(1, palette.sageZero);
		ctx.fillStyle = glowBottomRight;
		ctx.fillRect(0, 0, canvas.width, canvas.height);

		// 5. Cover Area
		if (coverImg) {
			const imgRatio = coverImg.width / coverImg.height;
			const targetRatio = width / coverHeight;
			let sx = 0;
			let sy = 0;
			let sWidth = coverImg.width;
			let sHeight = coverImg.height;

			if (imgRatio > targetRatio) {
				sHeight = coverImg.height;
				sWidth = sHeight * targetRatio;
				sx = (coverImg.width - sWidth) / 2;
			} else {
				sWidth = coverImg.width;
				sHeight = sWidth / targetRatio;
				sy = (coverImg.height - sHeight) / 2;
			}
			ctx.drawImage(
				coverImg,
				sx,
				sy,
				sWidth,
				sHeight,
				0,
				0,
				width,
				coverHeight,
			);

			// Seamless multi-stop bottom feather into poster background
			const fade = ctx.createLinearGradient(0, coverHeight - 96 * scale, 0, coverHeight);
			fade.addColorStop(0, palette.bgTransparent);
			fade.addColorStop(0.58, theme === "dark" ? "rgba(22, 20, 18, 0.72)" : "rgba(250, 248, 245, 0.72)");
			fade.addColorStop(1, palette.bg);
			ctx.fillStyle = fade;
			ctx.fillRect(0, coverHeight - 96 * scale, width, 96 * scale);
		} else {
			// Stylized Tea House decorative header when cover is absent or SVG
			ctx.save();
			const grad = ctx.createLinearGradient(0, 0, width, coverHeight);
			if (theme === "dark") {
				grad.addColorStop(0, "#241d18");
				grad.addColorStop(0.55, "#1b1816");
				grad.addColorStop(1, "#161918");
			} else {
				grad.addColorStop(0, "#f8efe7");
				grad.addColorStop(0.55, "#f5f1ec");
				grad.addColorStop(1, "#edf4f1");
			}
			ctx.fillStyle = grad;
			ctx.fillRect(0, 0, width, coverHeight);

			// Subtle dot-grid pattern
			ctx.fillStyle = theme === "dark" ? "rgba(244, 240, 234, 0.06)" : "rgba(28, 25, 23, 0.06)";
			const step = 18 * scale;
			for (let gx = step; gx < width; gx += step) {
				for (let gy = step; gy < coverHeight - 10 * scale; gy += step) {
					ctx.beginPath();
					ctx.arc(gx, gy, 1.1 * scale, 0, Math.PI * 2);
					ctx.fill();
				}
			}

			// Accent orb glow
			const orb = ctx.createRadialGradient(
				width * 0.78,
				coverHeight * 0.25,
				0,
				width * 0.78,
				coverHeight * 0.25,
				150 * scale,
			);
			orb.addColorStop(0, palette.accentSoft);
			orb.addColorStop(1, palette.accentZero);
			ctx.fillStyle = orb;
			ctx.fillRect(0, 0, width, coverHeight);

			// Top-left site brand tag
			ctx.font = `700 ${12 * scale}px ${displayFont}`;
			ctx.fillStyle = palette.accent;
			ctx.textAlign = "left";
			ctx.textBaseline = "middle";
			ctx.fillText(siteTitle, padding, 34 * scale);

			// Large subtle watermark of title (clamped to contentWidth with padding)
			ctx.font = `700 ${28 * scale}px ${displayFont}`;
			ctx.fillStyle = theme === "dark" ? "rgba(244, 240, 234, 0.09)" : "rgba(28, 25, 23, 0.065)";
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.fillText(title, width / 2, coverHeight * 0.56, contentWidth);

			// Seamless bottom fade (same RGB alpha=0 to avoid gray band on light theme)
			const fade = ctx.createLinearGradient(0, coverHeight - 54 * scale, 0, coverHeight);
			fade.addColorStop(0, palette.bgTransparent);
			fade.addColorStop(1, palette.bg);
			ctx.fillStyle = fade;
			ctx.fillRect(0, coverHeight - 54 * scale, width, 54 * scale);
			ctx.restore();
		}

		// Top subtle accent bar
		ctx.fillStyle = palette.accent;
		ctx.fillRect(0, 0, width, 3 * scale);

		// 6. Content Section
		let drawY = coverHeight + 14 * scale;

		// Date & Host Pill Row
		const dateText = formatDisplayDate(pubDate);
		const hostText = formatHost(url);
		ctx.font = `600 ${11.5 * scale}px ${monoFont}`;
		const dateMetrics = ctx.measureText(dateText);
		const pillW = dateMetrics.width + 20 * scale;
		const pillH = 24 * scale;

		drawRoundedRect(ctx, padding, drawY, pillW, pillH, 6 * scale);
		ctx.fillStyle = palette.accentSoft;
		ctx.fill();
		ctx.strokeStyle =
			theme === "dark"
				? "rgba(238, 124, 55, 0.35)"
				: "rgba(223, 108, 39, 0.28)";
		ctx.lineWidth = 1 * scale;
		ctx.stroke();

		ctx.fillStyle = palette.accent;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(dateText, padding + pillW / 2, drawY + pillH / 2 + 0.5 * scale);

		if (hostText) {
			ctx.font = `500 ${11 * scale}px ${monoFont}`;
			ctx.fillStyle = palette.inkMuted;
			ctx.textAlign = "right";
			ctx.textBaseline = "middle";
			ctx.fillText(hostText, width - padding, drawY + pillH / 2);
		}

		drawY += pillH + 16 * scale;

		// Title
		ctx.textAlign = "left";
		ctx.textBaseline = "top";
		ctx.font = `700 ${23 * scale}px ${displayFont}`;
		ctx.fillStyle = palette.ink;
		titleLines.forEach((line) => {
			ctx.fillText(line, padding, drawY);
			drawY += titleLineHeight;
		});
		drawY += 12 * scale;

		// Description with sleek accent rail
		if (descLines.length > 0) {
			const blockH = descLines.length * descLineHeight;
			drawRoundedRect(
				ctx,
				padding,
				drawY + 2 * scale,
				3 * scale,
				Math.max(16 * scale, blockH - 6 * scale),
				2 * scale,
			);
			ctx.fillStyle = palette.accent;
			ctx.fill();

			ctx.font = `400 ${13.5 * scale}px ${bodyFont}`;
			ctx.fillStyle = palette.inkSecondary;
			descLines.forEach((line) => {
				ctx.fillText(line, padding + 14 * scale, drawY);
				drawY += descLineHeight;
			});
			drawY += 20 * scale;
		} else {
			drawY += 10 * scale;
		}

		// Divider
		ctx.beginPath();
		ctx.strokeStyle = palette.border;
		ctx.lineWidth = 1 * scale;
		ctx.moveTo(padding, drawY);
		ctx.lineTo(width - padding, drawY);
		ctx.stroke();
		drawY += 22 * scale;

		// 7. Footer: Author + QR Card
		const footerY = drawY;
		const avatarSize = 52 * scale;
		const avatarY = footerY + (footerHeight - avatarSize) / 2;

		if (avatarImg) {
			ctx.save();
			drawRoundedRect(ctx, padding, avatarY, avatarSize, avatarSize, 14 * scale);
			ctx.clip();
			ctx.drawImage(avatarImg, padding, avatarY, avatarSize, avatarSize);
			ctx.restore();

			drawRoundedRect(ctx, padding, avatarY, avatarSize, avatarSize, 14 * scale);
			ctx.strokeStyle = palette.border;
			ctx.lineWidth = 1.5 * scale;
			ctx.stroke();
		}

		const authorTextX = padding + (avatarImg ? avatarSize + 14 * scale : 0);
		const centerY = footerY + footerHeight / 2;

		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.fillStyle = palette.inkMuted;
		ctx.font = `500 ${11 * scale}px ${bodyFont}`;
		ctx.fillText(i18n(I18nKey.author), authorTextX, centerY - 12 * scale);

		ctx.fillStyle = palette.ink;
		ctx.font = `700 ${17 * scale}px ${displayFont}`;
		ctx.fillText(author, authorTextX, centerY + 11 * scale);

		// Right: Crisp Rounded QR Badge
		const qrSize = 68 * scale;
		const qrX = width - padding - qrSize;

		drawRoundedRect(ctx, qrX, footerY, qrSize, qrSize, 10 * scale);
		ctx.fillStyle = palette.qrBg;
		ctx.fill();
		ctx.strokeStyle = palette.border;
		ctx.lineWidth = 1 * scale;
		ctx.stroke();

		const qrInner = 58 * scale;
		const qrPad = (qrSize - qrInner) / 2;
		if (qrImg) {
			ctx.drawImage(qrImg, qrX + qrPad, footerY + qrPad, qrInner, qrInner);
		}

		// Site Title left of QR
		const siteInfoX = qrX - 14 * scale;
		ctx.textAlign = "right";
		ctx.textBaseline = "middle";
		ctx.fillStyle = palette.inkMuted;
		ctx.font = `500 ${11 * scale}px ${bodyFont}`;
		ctx.fillText(i18n(I18nKey.scanToRead), siteInfoX, centerY - 12 * scale);

		ctx.fillStyle = palette.ink;
		ctx.font = `700 ${15.5 * scale}px ${bodyFont}`;
		ctx.fillText(siteTitle, siteInfoX, centerY + 11 * scale);

		// Subtle outer frame border
		ctx.strokeStyle = palette.border;
		ctx.lineWidth = 2 * scale;
		ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

		const dataUrl = canvas.toDataURL("image/png");
		cachedPosters[theme] = dataUrl;
		if (posterTheme === theme) {
			posterImage = dataUrl;
		}
		generating = false;
	} catch (error) {
		console.error("Failed to generate poster:", error);
		generating = false;
	}
}

function downloadPoster() {
	if (posterImage) {
		const a = document.createElement("a");
		a.href = posterImage;
		a.download = `poster-${title.replace(/\s+/g, "-")}.png`;
		a.click();
	}
}

function closeModal() {
	if (!showModal) return;
	modalOpen = false;
	if (closeTimer) clearTimeout(closeTimer);
	closeTimer = setTimeout(() => {
		showModal = false;
		closeTimer = null;
	}, 220);
}

function handleKeydown(e: KeyboardEvent) {
	if (showModal && e.key === "Escape") {
		closeModal();
	}
}

function copyLink() {
	navigator.clipboard.writeText(url);
	copied = true;
	setTimeout(() => {
		copied = false;
	}, 2000);
}

function portal(node: HTMLElement) {
	document.body.appendChild(node);
	return {
		destroy() {
			if (node.parentNode) {
				node.parentNode.removeChild(node);
			}
		},
	};
}
</script>

<svelte:window on:keydown={handleKeydown} />

<!-- Trigger Button -->
<button
	type="button"
	class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
	on:click={openAndGenerate}
	aria-label="Generate Share Poster"
>
	<Icon icon="material-symbols:share" size="sm" />
	<span>{i18n(I18nKey.shareArticle)}</span>
</button>

<!-- Tea House Modal -->
{#if showModal}
	<!-- svelte-ignore a11y-click-events-have-key-events -->
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div
		use:portal
		class="tea-poster-backdrop fixed inset-0 z-9999 flex items-center justify-center p-4"
		class:is-open={modalOpen}
		on:click={closeModal}
	>
		<div
			role="dialog"
			aria-modal="true"
			aria-label={i18n(I18nKey.shareArticle)}
			class="tea-poster-dialog w-full max-w-[440px] max-h-[92dvh] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-md)] overflow-hidden flex flex-col"
			class:is-open={modalOpen}
			on:click={(e) => e.stopPropagation()}
		>
			<!-- Modal Header -->
			<div class="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface)]">
				<div class="flex items-center gap-2.5 min-w-0">
					<span class="w-1 h-4 rounded-full bg-[var(--accent-vivid)] shrink-0"></span>
					<span class="text-sm font-bold text-[var(--ink)] truncate">
						{i18n(I18nKey.shareArticle)}
					</span>
				</div>
				<div class="flex items-center gap-1.5 shrink-0">
					<button
						type="button"
						on:click={togglePosterTheme}
						class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[0.72rem] font-medium text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] transition-colors cursor-pointer"
						title="切换海报明暗主题"
					>
						{#if posterTheme === "dark"}
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
							</svg>
						{:else}
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<circle cx="12" cy="12" r="4" />
								<path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
							</svg>
						{/if}
						<span>{posterTheme === "dark" ? "暗色海报" : "亮色海报"}</span>
					</button>
					<button
						type="button"
						on:click={closeModal}
						aria-label="关闭"
						class="w-7 h-7 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] flex items-center justify-center transition-colors cursor-pointer"
					>
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M18 6 6 18M6 6l12 12" />
						</svg>
					</button>
				</div>
			</div>

			<!-- Poster Preview Area -->
			<div class="p-5 flex-1 overflow-y-auto flex justify-center items-center bg-[var(--bg)] min-h-[260px]">
				{#if posterImage}
					<img
						src={posterImage}
						alt="Poster"
						class="max-w-full h-auto rounded-xl border border-[var(--border)] shadow-[var(--shadow-md)]"
					/>
				{:else}
					<div class="flex flex-col items-center gap-3 py-10">
						<div
							class="w-7 h-7 border-2 border-[var(--border-strong)] rounded-full animate-spin"
							style="border-top-color: var(--accent-vivid);"
						></div>
						<span class="text-xs text-[var(--ink-muted)]">
							{i18n(I18nKey.generatingPoster)}
						</span>
					</div>
				{/if}
			</div>

			<!-- Modal Footer Actions -->
			<div class="p-4 border-t border-[var(--border)] bg-[var(--surface)] grid grid-cols-2 gap-2.5">
				<button
					type="button"
					class="py-2.5 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
					on:click={copyLink}
				>
					{#if copied}
						<Icon icon="material-symbols:check" size="sm" />
						<span>{i18n(I18nKey.copied)}</span>
					{:else}
						<Icon icon="material-symbols:link" size="sm" />
						<span>{i18n(I18nKey.copyLink)}</span>
					{/if}
				</button>
				<button
					type="button"
					class="py-2.5 px-3 rounded-xl bg-[var(--accent-vivid)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 shadow-[var(--shadow-xs)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
					on:click={downloadPoster}
					disabled={!posterImage || generating}
				>
					<Icon icon="material-symbols:download" size="sm" />
					<span>{i18n(I18nKey.savePoster)}</span>
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	:global(.tea-poster-backdrop) {
		background-color: rgba(0, 0, 0, 0);
		backdrop-filter: blur(0px);
		-webkit-backdrop-filter: blur(0px);
		opacity: 0;
		pointer-events: none;
		transition:
			opacity 0.22s cubic-bezier(0.22, 1, 0.36, 1),
			background-color 0.22s cubic-bezier(0.22, 1, 0.36, 1),
			backdrop-filter 0.22s cubic-bezier(0.22, 1, 0.36, 1);
	}

	:global(.tea-poster-backdrop.is-open) {
		background-color: rgba(0, 0, 0, 0.65);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		opacity: 1;
		pointer-events: auto;
	}

	:global(.tea-poster-dialog) {
		opacity: 0;
		transform: translate3d(0, 14px, 0) scale(0.94);
		transition:
			opacity 0.22s cubic-bezier(0.22, 1, 0.36, 1),
			transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
		will-change: transform, opacity;
	}

	:global(.tea-poster-dialog.is-open) {
		opacity: 1;
		transform: translate3d(0, 0, 0) scale(1);
	}
</style>
