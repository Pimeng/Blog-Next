import type { AccentColor, StarFriend } from "./types";
import { ACCENT_PALETTE, FALLBACK_ACCENTS } from "./types";

export { portal as portalToBody } from "@/utils/svelte-portal";

export function getFriendAccent(friend: StarFriend, idx: number): AccentColor {
	if (friend.accent?.main && friend.accent?.soft) {
		return friend.accent;
	}
	const firstTag = friend.tags?.[0];
	if (firstTag && ACCENT_PALETTE[firstTag]) {
		if (firstTag === "Blog" && idx % 3 === 1) {
			return FALLBACK_ACCENTS[3];
		}
		return ACCENT_PALETTE[firstTag];
	}
	return FALLBACK_ACCENTS[idx % FALLBACK_ACCENTS.length];
}

export function formatHost(siteurl: string): string {
	return siteurl
		.replace(/^https?:\/\//, "")
		.replace(/^\/\//, "")
		.replace(/\/$/, "");
}

export function resolveHref(siteurl: string): string {
	if (siteurl.startsWith("//")) return `https:${siteurl}`;
	if (/^https?:\/\//.test(siteurl)) return siteurl;
	return `https://${siteurl}`;
}

export function isLatinOnly(text?: string): boolean {
	if (!text) return false;
	const trimmed = text.trim();
	return (
		/[A-Za-z]/.test(trimmed) &&
		!/[\u3000-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/.test(trimmed)
	);
}

export function clamp(val: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, val));
}

export function getTitleFontEm(rawTitle: string): string {
	let visualUnits = 0;
	for (const ch of rawTitle) {
		const code = ch.codePointAt(0) ?? 0;
		if (code > 0x2e7f) {
			visualUnits += 1.0;
		} else if (ch === "M" || ch === "W") {
			visualUnits += 0.84;
		} else if (ch >= "A" && ch <= "Z") {
			visualUnits += 0.7;
		} else if ("ilI1'., !|:;tfjr".includes(ch)) {
			visualUnits += 0.4;
		} else {
			visualUnits += 0.58;
		}
	}
	const units = Math.max(1.8, visualUnits);
	// Scale titles cleanly to ~70% of the 3.55em logo height (max 2.24em), gracefully stepping down to 1.48em for longer names
	const em = clamp(14.5 / units, 1.48, 2.24);
	return em.toFixed(3);
}

export function posMod(n: number, m: number): number {
	return ((n % m) + m) % m;
}

export function wrapDelta(val: number, span: number): number {
	let r = posMod(val, span);
	if (r > span / 2) r -= span;
	return r;
}

export function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function nonPassiveWheel(
	node: HTMLElement,
	handler: (e: WheelEvent) => void,
): { destroy: () => void } {
	node.addEventListener("wheel", handler, { passive: false });
	return {
		destroy() {
			node.removeEventListener("wheel", handler);
		},
	};
}
