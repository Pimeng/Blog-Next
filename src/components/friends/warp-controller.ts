import { prewarmExternalUrl } from "@/utils/page-preloader";
import { formatHost, resolveHref } from "./helpers";
import type { AccentColor, StarFriend, WarpPortalState } from "./types";
import {
	consumeWarpReturnPayload,
	isReturningPhase,
	resolveVisibleVisitArrowCenter,
	saveWarpReturnPayload,
} from "./warp-storage";

export interface WarpControllerDeps {
	getPortal: () => WarpPortalState | null;
	setPortal: (next: WarpPortalState | null) => void;
	getFriends: () => readonly StarFriend[];
	getPickedAccent: () => AccentColor;
	getPrefersReducedMotion: () => boolean;
	openCardInstantly: (index: number) => void;
}

export interface WarpController {
	clearPending: () => void;
	launchWarp: () => void;
	cancelWarp: () => void;
	handleVisitClick: (event: MouseEvent, friend: StarFriend) => void;
	handlePageShow: (event: PageTransitionEvent) => void;
	checkBackForwardReturn: () => void;
	dispose: () => void;
}

export function createWarpController(deps: WarpControllerDeps): WarpController {
	let warpTimers: number[] = [];
	let warpAbort: AbortController | null = null;

	function clearPending(): void {
		for (const id of warpTimers) {
			window.clearTimeout(id);
		}
		warpTimers = [];
		if (warpAbort) {
			warpAbort.abort();
			warpAbort = null;
		}
	}

	function playWarpReturn(source: {
		friend: StarFriend;
		href: string;
		host: string;
		accent: string;
		originX: number;
		originY: number;
		syncOffsetMs?: number;
	}): void {
		if (deps.getPrefersReducedMotion()) {
			clearPending();
			deps.setPortal(null);
			document.documentElement.removeAttribute("data-tea-warp-returning");
			document.getElementById("tea-warp-return-veil")?.remove();
			return;
		}
		clearPending();
		const vw = window.innerWidth || 1280;
		const vh = window.innerHeight || 720;
		const ox = Math.min(vw, Math.max(0, source.originX));
		const oy = Math.min(vh, Math.max(0, source.originY));
		const maxRadius =
			Math.hypot(Math.max(ox, vw - ox), Math.max(oy, vh - oy)) + 40;
		const elapsedMs = Math.max(0, Math.round(source.syncOffsetMs ?? 0));

		deps.setPortal({
			friend: source.friend,
			href: source.href,
			host: source.host,
			accent: source.accent,
			originX: ox,
			originY: oy,
			maxRadius,
			phase: "returning-converge",
			statusText: `已从 ${source.friend.title} 返航 · 欢迎回到茶馆`,
			probeDone: true,
			syncOffsetMs: elapsedMs,
		});

		requestAnimationFrame(() => {
			document.documentElement.removeAttribute("data-tea-warp-returning");
			document.getElementById("tea-warp-return-veil")?.remove();
		});

		const closeDelay = Math.max(260, 860 - elapsedMs);

		warpTimers.push(
			window.setTimeout(() => {
				const cur = deps.getPortal();
				if (
					cur &&
					(cur.phase === "returning" || cur.phase === "returning-converge")
				) {
					const liveArrow = resolveVisibleVisitArrowCenter();
					const targetX = liveArrow ? liveArrow.x : cur.originX;
					const targetY = liveArrow ? liveArrow.y : cur.originY;
					const curVw = window.innerWidth || vw;
					const curVh = window.innerHeight || vh;
					deps.setPortal({
						...cur,
						originX: targetX,
						originY: targetY,
						maxRadius:
							Math.hypot(
								Math.max(targetX, curVw - targetX),
								Math.max(targetY, curVh - targetY),
							) + 40,
						phase: "returning-close",
					});
				}
			}, closeDelay),
		);

		warpTimers.push(
			window.setTimeout(() => {
				const cur = deps.getPortal();
				if (cur && isReturningPhase(cur.phase)) {
					deps.setPortal(null);
				}
			}, closeDelay + 640),
		);
	}

	function launchWarp(): void {
		const portal = deps.getPortal();
		if (!portal || portal.phase === "warping" || portal.phase === "canceling") {
			return;
		}
		clearPending();
		const targetHref = portal.href;
		saveWarpReturnPayload(portal);
		deps.setPortal({
			...portal,
			phase: "warping",
			statusText: "航道就绪 · 正在跃迁…",
		});
		warpTimers.push(
			window.setTimeout(() => {
				window.location.href = targetHref;
			}, 430),
		);
	}

	function cancelWarp(): void {
		const portal = deps.getPortal();
		if (!portal || portal.phase === "canceling") return;
		clearPending();
		deps.setPortal({ ...portal, phase: "canceling" });
		warpTimers.push(
			window.setTimeout(() => {
				deps.setPortal(null);
			}, 290),
		);
	}

	function handleVisitClick(event: MouseEvent, friend: StarFriend): void {
		if (
			event.defaultPrevented ||
			event.button !== 0 ||
			event.ctrlKey ||
			event.metaKey ||
			event.shiftKey ||
			event.altKey ||
			deps.getPrefersReducedMotion()
		) {
			return;
		}

		event.preventDefault();
		event.stopPropagation();
		clearPending();

		const href = resolveHref(friend.siteurl);
		const host = formatHost(friend.siteurl);
		const rect = (
			event.currentTarget as HTMLElement | null
		)?.getBoundingClientRect();
		const vw = window.innerWidth || 1280;
		const vh = window.innerHeight || 720;
		const ox = rect ? rect.left + rect.width / 2 : event.clientX || vw / 2;
		const oy = rect ? rect.top + rect.height / 2 : event.clientY || vh / 2;
		const maxRadius =
			Math.hypot(Math.max(ox, vw - ox), Math.max(oy, vh - oy)) + 40;

		deps.setPortal({
			friend,
			href,
			host,
			accent: deps.getPickedAccent().main,
			originX: ox,
			originY: oy,
			maxRadius,
			phase: "expanding",
			statusText: "正在建立星际连接…",
			probeDone: false,
		});

		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				const cur = deps.getPortal();
				if (cur && cur.phase === "expanding") {
					deps.setPortal({ ...cur, phase: "warming" });
				}
			});
		});

		prewarmExternalUrl(href, { force: true });

		let minHoldDone = false;
		let probeSettled = false;

		const maybeLaunch = () => {
			const cur = deps.getPortal();
			if (!cur || cur.phase === "canceling" || cur.phase === "warping") {
				return;
			}
			if (minHoldDone && probeSettled) {
				launchWarp();
			}
		};

		warpTimers.push(
			window.setTimeout(() => {
				minHoldDone = true;
				const cur = deps.getPortal();
				if (cur && !probeSettled) {
					deps.setPortal({
						...cur,
						statusText: "网络稍慢，正在预热连接…",
					});
				}
				maybeLaunch();
			}, 620),
		);

		warpTimers.push(
			window.setTimeout(() => {
				probeSettled = true;
				minHoldDone = true;
				maybeLaunch();
			}, 2150),
		);

		const controller = new AbortController();
		warpAbort = controller;
		warpTimers.push(window.setTimeout(() => controller.abort(), 1950));

		let probeUrl = href;
		try {
			probeUrl = `${new URL(href).origin}/`;
		} catch {
			// keep href
		}

		fetch(probeUrl, {
			mode: "no-cors",
			cache: "no-store",
			signal: controller.signal,
		})
			.catch(() => {
				// Network error / abort still resolves readiness cleanly
			})
			.finally(() => {
				probeSettled = true;
				const cur = deps.getPortal();
				if (cur && cur.phase === "warming") {
					deps.setPortal({
						...cur,
						probeDone: true,
						statusText: "连接就绪 · 准备起飞",
					});
				}
				maybeLaunch();
			});
	}

	function handlePageShow(event: PageTransitionEvent): void {
		const portal = deps.getPortal();
		if (portal && portal.phase === "warping") {
			consumeWarpReturnPayload();
			playWarpReturn({
				friend: portal.friend,
				href: portal.href,
				host: portal.host,
				accent: portal.accent,
				originX: portal.originX,
				originY: portal.originY,
			});
			return;
		}
		if (event.persisted && portal) {
			clearPending();
			deps.setPortal(null);
		}
	}

	function checkBackForwardReturn(): void {
		const navEntry = performance.getEntriesByType("navigation")[0] as
			| PerformanceNavigationTiming
			| undefined;
		const pendingReturn = consumeWarpReturnPayload();
		if (!pendingReturn || navEntry?.type === "reload") return;

		const win = window as Window & { __teaWarpReturnStartTime?: number };
		const startTime = win.__teaWarpReturnStartTime;
		delete win.__teaWarpReturnStartTime;
		const syncOffsetMs =
			typeof startTime === "number"
				? Math.max(0, Math.round(performance.now() - startTime))
				: 0;

		const friends = deps.getFriends();
		const targetHref = resolveHref(pendingReturn.siteurl);
		const matchedIdx = friends.findIndex(
			(f) => resolveHref(f.siteurl) === targetHref,
		);
		if (matchedIdx >= 0) deps.openCardInstantly(matchedIdx);
		const vw = window.innerWidth || 1280;
		const vh = window.innerHeight || 720;
		playWarpReturn({
			friend:
				matchedIdx >= 0
					? friends[matchedIdx]
					: {
							title: pendingReturn.title,
							imgurl: pendingReturn.imgurl,
							desc: "",
							siteurl: pendingReturn.siteurl,
						},
			href: targetHref,
			host: pendingReturn.host,
			accent: pendingReturn.accent,
			originX: pendingReturn.originX ?? vw / 2,
			originY: pendingReturn.originY ?? vh / 2,
			syncOffsetMs,
		});
	}

	return {
		clearPending,
		launchWarp,
		cancelWarp,
		handleVisitClick,
		handlePageShow,
		checkBackForwardReturn,
		dispose: clearPending,
	};
}
