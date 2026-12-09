import QRCode from "qrcode";
import {
	drawRoundedRect,
	formatDisplayDate,
	formatHost,
	getLines,
	isSvgUrl,
	loadImage,
} from "./poster-canvas-utils";
import {
	PALETTES,
	POSTER_FONTS,
	type PosterPalette,
	type PosterTheme,
} from "./poster-theme";

export interface SharePosterOptions {
	theme: PosterTheme;
	title: string;
	author: string;
	description: string;
	pubDate: string;
	coverImage: string | null;
	url: string;
	siteTitle: string;
	avatar: string | null;
	authorLabel: string;
	scanToReadLabel: string;
}

function drawBackground(
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number,
	palette: PosterPalette,
): void {
	ctx.fillStyle = palette.bg;
	ctx.fillRect(0, 0, width, height);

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
	ctx.fillRect(0, 0, width, height);

	const glowBottomRight = ctx.createRadialGradient(
		width * 0.88,
		height * 0.92,
		0,
		width * 0.88,
		height * 0.92,
		width * 0.72,
	);
	glowBottomRight.addColorStop(0, palette.sageSoft);
	glowBottomRight.addColorStop(1, palette.sageZero);
	ctx.fillStyle = glowBottomRight;
	ctx.fillRect(0, 0, width, height);
}

function drawCoverPhoto(
	ctx: CanvasRenderingContext2D,
	coverImg: HTMLImageElement,
	width: number,
	coverHeight: number,
	scale: number,
	theme: PosterTheme,
	palette: PosterPalette,
): void {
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
	ctx.drawImage(coverImg, sx, sy, sWidth, sHeight, 0, 0, width, coverHeight);

	const fade = ctx.createLinearGradient(
		0,
		coverHeight - 96 * scale,
		0,
		coverHeight,
	);
	fade.addColorStop(0, palette.bgTransparent);
	fade.addColorStop(
		0.58,
		theme === "dark" ? "rgba(22, 20, 18, 0.72)" : "rgba(250, 248, 245, 0.72)",
	);
	fade.addColorStop(1, palette.bg);
	ctx.fillStyle = fade;
	ctx.fillRect(0, coverHeight - 96 * scale, width, 96 * scale);
}

function drawDecorativeHeader(
	ctx: CanvasRenderingContext2D,
	width: number,
	coverHeight: number,
	padding: number,
	contentWidth: number,
	scale: number,
	theme: PosterTheme,
	palette: PosterPalette,
	siteTitle: string,
	title: string,
): void {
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

	ctx.fillStyle =
		theme === "dark" ? "rgba(244, 240, 234, 0.06)" : "rgba(28, 25, 23, 0.06)";
	const step = 18 * scale;
	for (let gx = step; gx < width; gx += step) {
		for (let gy = step; gy < coverHeight - 10 * scale; gy += step) {
			ctx.beginPath();
			ctx.arc(gx, gy, 1.1 * scale, 0, Math.PI * 2);
			ctx.fill();
		}
	}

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

	ctx.font = `700 ${12 * scale}px ${POSTER_FONTS.display}`;
	ctx.fillStyle = palette.accent;
	ctx.textAlign = "left";
	ctx.textBaseline = "middle";
	ctx.fillText(siteTitle, padding, 34 * scale);

	ctx.font = `700 ${28 * scale}px ${POSTER_FONTS.display}`;
	ctx.fillStyle =
		theme === "dark"
			? "rgba(244, 240, 234, 0.09)"
			: "rgba(28, 25, 23, 0.065)";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(title, width / 2, coverHeight * 0.56, contentWidth);

	const fade = ctx.createLinearGradient(
		0,
		coverHeight - 54 * scale,
		0,
		coverHeight,
	);
	fade.addColorStop(0, palette.bgTransparent);
	fade.addColorStop(1, palette.bg);
	ctx.fillStyle = fade;
	ctx.fillRect(0, coverHeight - 54 * scale, width, 54 * scale);
	ctx.restore();
}

export async function generateSharePoster(
	opts: SharePosterOptions,
): Promise<string> {
	if (typeof document !== "undefined" && document.fonts?.ready) {
		await Promise.race([
			document.fonts.ready,
			new Promise((r) => setTimeout(r, 800)),
		]);
	}

	const { theme, title, author, description, pubDate, coverImage, url } = opts;
	const palette = PALETTES[theme];
	const scale = 2;
	const width = 440 * scale;
	const padding = 28 * scale;
	const contentWidth = width - padding * 2;

	const qrCodeUrl = await QRCode.toDataURL(url, {
		margin: 1,
		width: 120 * scale,
		color: { dark: palette.qrDark, light: palette.qrBg },
	});
	const posterCoverImage =
		coverImage && !isSvgUrl(coverImage) ? coverImage : null;

	const [qrImg, coverImg, avatarImg] = await Promise.all([
		loadImage(qrCodeUrl),
		posterCoverImage ? loadImage(posterCoverImage) : Promise.resolve(null),
		opts.avatar ? loadImage(opts.avatar) : Promise.resolve(null),
	]);

	const canvas = document.createElement("canvas");
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas context not available");
	canvas.width = width;
	canvas.height = 1200 * scale;

	const coverHeight = (coverImg ? 220 : 148) * scale;
	let totalH = coverHeight + 20 * scale + 26 * scale + 14 * scale;

	ctx.font = `700 ${23 * scale}px ${POSTER_FONTS.display}`;
	const titleLines = getLines(ctx, title, contentWidth).slice(0, 4);
	const titleLineHeight = 32 * scale;
	totalH += titleLines.length * titleLineHeight + 14 * scale;

	const cleanDesc =
		description && description.trim() !== title.trim()
			? description.trim()
			: "";
	let descLines: string[] = [];
	const descLineHeight = 23 * scale;
	if (cleanDesc) {
		ctx.font = `400 ${13.5 * scale}px ${POSTER_FONTS.body}`;
		descLines = getLines(ctx, cleanDesc, contentWidth - 16 * scale).slice(0, 4);
		totalH += descLines.length * descLineHeight + 22 * scale;
	} else {
		totalH += 10 * scale;
	}

	const footerHeight = 68 * scale;
	totalH += 22 * scale + footerHeight + padding;
	canvas.height = Math.ceil(totalH);

	drawBackground(ctx, canvas.width, canvas.height, palette);

	if (coverImg) {
		drawCoverPhoto(ctx, coverImg, width, coverHeight, scale, theme, palette);
	} else {
		drawDecorativeHeader(
			ctx,
			width,
			coverHeight,
			padding,
			contentWidth,
			scale,
			theme,
			palette,
			opts.siteTitle,
			title,
		);
	}

	ctx.fillStyle = palette.accent;
	ctx.fillRect(0, 0, width, 3 * scale);

	let drawY = coverHeight + 14 * scale;
	const dateText = formatDisplayDate(pubDate);
	const hostText = formatHost(url);
	ctx.font = `600 ${11.5 * scale}px ${POSTER_FONTS.mono}`;
	const pillW = ctx.measureText(dateText).width + 20 * scale;
	const pillH = 24 * scale;

	drawRoundedRect(ctx, padding, drawY, pillW, pillH, 6 * scale);
	ctx.fillStyle = palette.accentSoft;
	ctx.fill();
	ctx.strokeStyle =
		theme === "dark" ? "rgba(238, 124, 55, 0.35)" : "rgba(223, 108, 39, 0.28)";
	ctx.lineWidth = 1 * scale;
	ctx.stroke();

	ctx.fillStyle = palette.accent;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(dateText, padding + pillW / 2, drawY + pillH / 2 + 0.5 * scale);

	if (hostText) {
		ctx.font = `500 ${11 * scale}px ${POSTER_FONTS.mono}`;
		ctx.fillStyle = palette.inkMuted;
		ctx.textAlign = "right";
		ctx.textBaseline = "middle";
		ctx.fillText(hostText, width - padding, drawY + pillH / 2);
	}

	drawY += pillH + 16 * scale;
	ctx.textAlign = "left";
	ctx.textBaseline = "top";
	ctx.font = `700 ${23 * scale}px ${POSTER_FONTS.display}`;
	ctx.fillStyle = palette.ink;
	titleLines.forEach((line) => {
		ctx.fillText(line, padding, drawY);
		drawY += titleLineHeight;
	});
	drawY += 12 * scale;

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

		ctx.font = `400 ${13.5 * scale}px ${POSTER_FONTS.body}`;
		ctx.fillStyle = palette.inkSecondary;
		descLines.forEach((line) => {
			ctx.fillText(line, padding + 14 * scale, drawY);
			drawY += descLineHeight;
		});
		drawY += 20 * scale;
	} else {
		drawY += 10 * scale;
	}

	ctx.beginPath();
	ctx.strokeStyle = palette.border;
	ctx.lineWidth = 1 * scale;
	ctx.moveTo(padding, drawY);
	ctx.lineTo(width - padding, drawY);
	ctx.stroke();
	drawY += 22 * scale;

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
	ctx.font = `500 ${11 * scale}px ${POSTER_FONTS.body}`;
	ctx.fillText(opts.authorLabel, authorTextX, centerY - 12 * scale);

	ctx.fillStyle = palette.ink;
	ctx.font = `700 ${17 * scale}px ${POSTER_FONTS.display}`;
	ctx.fillText(author, authorTextX, centerY + 11 * scale);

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

	const siteInfoX = qrX - 14 * scale;
	ctx.textAlign = "right";
	ctx.textBaseline = "middle";
	ctx.fillStyle = palette.inkMuted;
	ctx.font = `500 ${11 * scale}px ${POSTER_FONTS.body}`;
	ctx.fillText(opts.scanToReadLabel, siteInfoX, centerY - 12 * scale);

	ctx.fillStyle = palette.ink;
	ctx.font = `700 ${15.5 * scale}px ${POSTER_FONTS.body}`;
	ctx.fillText(opts.siteTitle, siteInfoX, centerY + 11 * scale);

	ctx.strokeStyle = palette.border;
	ctx.lineWidth = 2 * scale;
	ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

	return canvas.toDataURL("image/png");
}
