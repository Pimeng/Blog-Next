import type { WarpPhase, WarpPortalState, WarpReturnPayload } from "./types";
import { WARP_RETURN_KEY, WARP_RETURN_TTL_MS } from "./types";

export function isReturningPhase(phase: WarpPhase): boolean {
	return (
		phase === "returning" ||
		phase === "returning-converge" ||
		phase === "returning-close"
	);
}

export function saveWarpReturnPayload(portal: WarpPortalState): void {
	try {
		sessionStorage.setItem(
			WARP_RETURN_KEY,
			JSON.stringify({
				title: portal.friend.title,
				imgurl: portal.friend.imgurl,
				siteurl: portal.friend.siteurl,
				host: portal.host,
				accent: portal.accent,
				originX: portal.originX,
				originY: portal.originY,
				ts: Date.now(),
			}),
		);
	} catch {
		// Ignore private-mode storage errors
	}
}

export function consumeWarpReturnPayload(): WarpReturnPayload | null {
	try {
		const raw = sessionStorage.getItem(WARP_RETURN_KEY);
		if (!raw) return null;
		sessionStorage.removeItem(WARP_RETURN_KEY);
		const parsed = JSON.parse(raw) as WarpReturnPayload;
		if (!parsed || typeof parsed.ts !== "number") return null;
		if (Date.now() - parsed.ts > WARP_RETURN_TTL_MS) return null;
		return parsed;
	} catch {
		try {
			sessionStorage.removeItem(WARP_RETURN_KEY);
		} catch {
			// ignore
		}
		return null;
	}
}

export function resolveVisibleVisitArrowCenter(): { x: number; y: number } | null {
	if (typeof document === "undefined") return null;
	const arrows = Array.from(
		document.querySelectorAll<HTMLElement>("[data-visit-arrow]"),
	);
	const target =
		arrows.find((el) => {
			const face = el.closest(".star-3d-face");
			return face && face.getAttribute("aria-hidden") !== "true";
		}) || arrows[0];
	if (!target) return null;
	const rect = target.getBoundingClientRect();
	if (rect.width <= 0 || rect.height <= 0) return null;
	return {
		x: rect.left + rect.width / 2,
		y: rect.top + rect.height / 2,
	};
}
