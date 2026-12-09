import * as path from "node:path";
import type { ImageMetadata } from "astro";

const svgFiles = import.meta.glob<string>("../**/*.svg", {
	import: "default",
	query: "?url",
});

const rasterFiles = import.meta.glob<ImageMetadata>(
	"../**/*.{png,jpg,jpeg,webp,avif}",
	{
		import: "default",
	},
);

export function isLocalAssetPath(src: string): boolean {
	return !(
		src.startsWith("/") ||
		src.startsWith("http") ||
		src.startsWith("https") ||
		src.startsWith("data:")
	);
}

export async function resolveLocalImage(
	src: string,
	basePath = "",
): Promise<ImageMetadata | string | null> {
	const normalizedPath = path
		.normalize(path.join("..", basePath, src))
		.replace(/\\/g, "/");

	const isSvg = src.toLowerCase().endsWith(".svg");
	if (isSvg) {
		const loader = svgFiles[normalizedPath];
		if (loader) {
			return await loader();
		}
	} else {
		const loader = rasterFiles[normalizedPath];
		if (loader) {
			return await loader();
		}
	}

	console.error(
		`[ERROR] Image not found: ${normalizedPath.replace("../", "src/")}`,
	);
	return null;
}

export async function resolveLocalImageSrc(
	src: string,
	basePath = "",
): Promise<string> {
	if (!isLocalAssetPath(src)) return src;
	const resolved = await resolveLocalImage(src, basePath);
	if (!resolved) return src;
	return typeof resolved === "string" ? resolved : resolved.src;
}
