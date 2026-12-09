export function isSvgUrl(src: string): boolean {
	return src.startsWith("data:image/svg") || /\.svg(?:[?#]|$)/i.test(src);
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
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

export function getLines(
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

export function drawRoundedRect(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	width: number,
	height: number,
	radius: number,
): void {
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

export function formatDisplayDate(raw: string): string {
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

export function formatHost(rawUrl: string): string {
	try {
		return new URL(rawUrl).host;
	} catch {
		return "";
	}
}
