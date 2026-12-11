<script lang="ts">
	import { onDestroy, onMount, tick as svelteTick } from "svelte";
	import {
		dnsPrefetchOrigins,
		prewarmExternalUrl,
	} from "@/utils/page-preloader";
	import "./friend-card-surface.css";
	import ApplyFriendModal from "./ApplyFriendModal.svelte";
	import {
		createCard3DPointerHandlers,
		createInitialCard3DState,
		openCardAtRest,
		resetCard3DToIdle,
		startCardPickup,
		startCardRelease,
	} from "./card3d-controller";
	import {
		computeCardAnchor as resolveCardAnchor,
		computePickedDimensions,
		getViewportCenterForBackdrop,
		stepCard3DPhysics,
	} from "./card3d-physics";
	import Card3DInspector from "./Card3DInspector.svelte";
	import {
		applyDriftTransformsToDom,
		computeTagRecallLayout,
		initDriftWorld,
		stepCameraRig,
		stepDriftPhysics,
	} from "./cosmos-physics";
	import {
		animateGridGather,
		applyTntDetonationScatter,
		captureCosmosGridSnaps,
		createInitialCameraRig,
	} from "./cosmos-transitions";
	import FriendsCosmosStage from "./FriendsCosmosStage.svelte";
	import FriendsGrid from "./FriendsGrid.svelte";
	import FriendsHud from "./FriendsHud.svelte";
	import {
		clamp,
		getFriendAccent,
		posMod,
		resolveHref,
		wrapDelta,
	} from "./helpers";
	import MinecraftTntOverlay from "./MinecraftTntOverlay.svelte";
	import { createSkyGestureController } from "./sky-gestures";
	import {
		createStarfieldEnvironment,
		measureStarfieldCanvas,
		syncFxCanvas,
	} from "./starfield-lifecycle";
	import { createStars, drawStarfieldFrame } from "./starfield-renderer";
	import { createTntFxController } from "./tnt-fx";
	import type {
		ApplyPhase,
		CameraRigState,
		DriftState,
		ShootingStar,
		StarDot,
		StarFriend,
		TntVisualState,
		WarpPortalState,
	} from "./types";
	import {
		CARD_THICKNESS_SLICES_DESKTOP,
		CARD_THICKNESS_SLICES_MOBILE,
		DRIFT_CARD_H,
		DRIFT_CARD_W,
		FALLBACK_ACCENTS,
		MAX_ZOOM,
		MIN_ZOOM,
	} from "./types";
	import { createWarpController } from "./warp-controller";
	import WarpPortalOverlay from "./WarpPortalOverlay.svelte";

	export type { StarFriend } from "./types";

	export let friends: StarFriend[] = [];
	export let title = "友情链接";
	export let description = "与优秀的朋友们一起成长";
	export let hasApplySection = true;

	let selectedTag = "all";
	let viewMode: "cosmos" | "grid" = "cosmos";
	let paused = false;
	let isDarkTheme = true;
	let hoveredIndex: number | null = null;
	let prefersReducedMotion = false;

	let isGathering = false;
	let gatherAnims: Animation[] = [];
	const tntFx = createTntFxController();
	let tntVisual: TntVisualState = { ...tntFx.visual };
	let fxCanvasEl: HTMLCanvasElement | undefined;
	let fxCtx: CanvasRenderingContext2D | null = null;
	let fxW = 1440;
	let fxH = 780;

	let isMobile = false;
	let isStageVisible = true;
	let isDocumentVisible = true;
	let starFrameSkip = 0;
	let stageEl: HTMLDivElement | undefined;
	let bgViewportEl: HTMLDivElement | undefined;
	let skyLayerEl: HTMLDivElement | undefined;
	let backdropEl: HTMLDivElement | undefined;
	let canvasEl: HTMLCanvasElement | undefined;
	let starCtx: CanvasRenderingContext2D | null = null;
	let driftCardEls: Array<HTMLButtonElement | null> = [];
	let stageW = 1440;
	let stageH = 780;
	let worldW = 2200;
	let worldH = 1220;

	let cam: CameraRigState = createInitialCameraRig();
	let cardLod = 1;
	let lastTagFocusIdx: number | null = null;
	const tagRecallTargets = new Map<number, { tx: number; ty: number }>();
	let isPanningSky = false;
	let isPinchingSky = false;

	let driftStates: DriftState[] = [];
	let topZOrder = 20;
	let stars: StarDot[] = [];
	let shootingStars: ShootingStar[] = [];
	let pointerNormX = 0;
	let pointerNormY = 0;
	let rafId = 0;
	let lastTs = 0;

	let card3d = createInitialCard3DState();
	let pickedCardH = 503;
	let closeDuration = 0.4;
	let closeStartGlare = 1;

	let applyBtnEl: HTMLButtonElement | null = null;
	let viewToggleBtnEl: HTMLButtonElement | null = null;
	let applyModalRef: ApplyFriendModal | undefined;
	let applyPhase: ApplyPhase = "idle";
	let warpPortal: WarpPortalState | null = null;

	const skyGestures = createSkyGestureController({
		getViewMode: () => viewMode,
		hasPickedCard: () => card3d.pickedIndex !== null,
		getStageEl: () => stageEl,
		getSkyLayerEl: () => skyLayerEl,
		getStageSize: () => ({ stageW, stageH }),
		getCam: () => cam,
		onCamMutated: () => {
			cam = cam;
		},
		onPanningChange: (panning, pinching) => {
			isPanningSky = panning;
			isPinchingSky = pinching;
		},
		onClearHover: () => {
			hoveredIndex = null;
		},
		settleEntranceNow: () => env.settleEntranceNow(),
		applyDriftTransforms,
	});

	const card3dPointer = createCard3DPointerHandlers({
		getCard3D: () => card3d,
		getPickedCardH: () => pickedCardH,
		getBackdropEl: () => backdropEl,
		onMutated: () => {
			card3d = card3d;
		},
	});

	const warpController = createWarpController({
		getPortal: () => warpPortal,
		setPortal: (next) => {
			warpPortal = next;
		},
		getFriends: () => friends,
		getPickedAccent: () => pickedAccent,
		getPrefersReducedMotion: () => prefersReducedMotion,
		openCardInstantly,
	});

	const env = createStarfieldEnvironment({
		getObserveSizeEl: () => bgViewportEl,
		getStageEl: () => stageEl,
		getHasActiveEffects: () =>
			tntVisual.phase !== "idle" || tntVisual.fxHasContent,
		hasWarpPortal: () => warpPortal !== null,
		syncSize,
		syncFxCanvasSize,
		onThemeChange: (dark) => {
			isDarkTheme = dark;
			if (starCtx) drawStarfield(performance.now() / 1000, 0);
		},
		onReducedMotionChange: (reduced) => {
			prefersReducedMotion = reduced;
		},
		onStageVisibleChange: (visible) => {
			isStageVisible = visible;
		},
		onDocumentVisibleChange: (visible) => {
			isDocumentVisible = visible;
		},
		onPauseForThemeTransition: () => {
			if (rafId !== 0) {
				cancelAnimationFrame(rafId);
				rafId = 0;
			}
		},
		onKeydown: handleKeydown,
		onPageShow: warpController.handlePageShow,
		checkBackForwardReturn: warpController.checkBackForwardReturn,
		resumeLoop,
	});

	$: thicknessSlices = isMobile
		? CARD_THICKNESS_SLICES_MOBILE
		: CARD_THICKNESS_SLICES_DESKTOP;
	$: allTags = [...new Set(friends.flatMap((f) => f.tags || []))].sort();
	$: filteredIndices = friends
		.map((f, idx) =>
			selectedTag === "all" || Boolean(f.tags?.includes(selectedTag)) ? idx : -1,
		)
		.filter((idx) => idx >= 0);

	$: pickedIndex = card3d.pickedIndex;
	$: pickedFriend = pickedIndex !== null ? friends[pickedIndex] : null;
	$: if (pickedFriend && typeof window !== "undefined") {
		prewarmExternalUrl(resolveHref(pickedFriend.siteurl));
	}
	$: pickedAccent =
		pickedIndex !== null && pickedFriend
			? getFriendAccent(pickedFriend, pickedIndex)
			: FALLBACK_ACCENTS[0];

	$: normY = posMod(card3d.rotY, 360);
	$: isBackFacing = normY > 90 && normY < 270;
	$: isCardRestingFlat =
		card3d.pickupPhase === "open" &&
		!card3d.isDragging &&
		!card3d.autoLeveling &&
		Math.abs(card3d.velX) < 0.5 &&
		Math.abs(card3d.velY) < 0.5 &&
		Math.abs(card3d.rotX) < 0.05 &&
		(normY < 0.05 ||
			Math.abs(normY - 180) < 0.05 ||
			Math.abs(normY - 360) < 0.05);

	$: zoomPercent = Math.round(cam.camZoom * 100);
	$: if (cam.camZoom >= 1.28 && cardLod !== 1.6) cardLod = 1.6;
	else if (cam.camZoom <= 1.18 && cardLod !== 1) cardLod = 1;
	$: driftBoxW = Math.round(DRIFT_CARD_W * cardLod);
	$: driftBoxH = Math.round(DRIFT_CARD_H * cardLod);
	$: if (
		viewMode === "cosmos" &&
		driftStates.length > 0 &&
		(selectedTag ||
			hoveredIndex !== undefined ||
			pickedIndex !== undefined ||
			cardLod)
	) {
		void svelteTick().then(() => applyDriftTransforms());
	}

	$: nebulaShiftX1 = Math.sin(-cam.camX * 0.0014) * 95;
	$: nebulaShiftY1 = Math.sin(-cam.camY * 0.0014) * 75;
	$: nebulaShiftX2 = Math.cos(-cam.camX * 0.0019 + 0.8) * 120;
	$: nebulaShiftY2 = Math.cos(-cam.camY * 0.0019 + 0.5) * 90;
	$: nebulaScale = 1 + (cam.camZoom - MIN_ZOOM) * 0.12;

	function updatePickedDimensions(): void {
		const dims = computePickedDimensions();
		card3d.pickedCardW = dims.width;
		pickedCardH = dims.height;
		card3d = card3d;
	}

	function bringCardToFront(index: number): void {
		const d = driftStates[index];
		if (!d || d.zOrder >= topZOrder) return;
		topZOrder += 1;
		d.zOrder = topZOrder;
		driftStates = driftStates;
	}

	function applyDriftTransforms(): void {
		if (viewMode !== "cosmos" || driftStates.length === 0) return;
		applyDriftTransformsToDom({
			driftCardEls,
			driftStates,
			friends,
			selectedTag,
			hoveredIndex,
			pickedIndex: card3d.pickedIndex,
			camX: cam.camX,
			camY: cam.camY,
			camZoom: cam.camZoom,
			worldW,
			worldH,
			stageW,
			stageH,
			driftBoxW,
			driftBoxH,
			cardLod,
			isMobile,
		});
	}

	function resetZoom(): void {
		cam.zoomAnchorX = stageW / 2;
		cam.zoomAnchorY = stageH / 2;
		cam.camZoomTarget = 1;
	}

	function stepZoom(factor: number): void {
		cam.zoomAnchorX = stageW / 2;
		cam.zoomAnchorY = stageH / 2;
		cam.camFocusTarget = null;
		cam.camZoomTarget = clamp(cam.camZoomTarget * factor, MIN_ZOOM, MAX_ZOOM);
	}

	function selectTag(tag: string): void {
		env.settleEntranceNow();
		const isSameTag = selectedTag === tag;
		selectedTag = tag;
		cam.camFocusTarget = null;
		tagRecallTargets.clear();
		if (tag === "all") {
			lastTagFocusIdx = null;
			return;
		}
		if (viewMode !== "cosmos" || driftStates.length === 0) return;

		const res = computeTagRecallLayout({
			friends,
			driftStates,
			tagRecallTargets,
			tag,
			isSameTag,
			lastTagFocusIdx,
			camX: cam.camX,
			camY: cam.camY,
			camZoom: cam.camZoom,
			stageW,
			stageH,
			worldW,
			worldH,
			isMobile,
			prefersReducedMotion,
			bringCardToFront,
		});
		lastTagFocusIdx = res.focusIdx;
		if (res.recalledAny || res.focusTarget) {
			cam.camVx = 0;
			cam.camVy = 0;
		}
		if (res.focusTarget) cam.camFocusTarget = res.focusTarget;
	}

	function cancelGatherAnims(): void {
		for (const a of gatherAnims) {
			try {
				a.cancel();
			} catch {
				// ignore
			}
		}
		gatherAnims = [];
		isGathering = false;
	}

	async function transitionCosmosToGrid(): Promise<void> {
		if (!stageEl || driftStates.length === 0 || prefersReducedMotion) {
			viewMode = "grid";
			return;
		}
		cancelGatherAnims();
		hoveredIndex = null;
		cam.camVx = 0;
		cam.camVy = 0;
		cam.camFocusTarget = null;
		cam.camZoomTarget = cam.camZoom;

		const snaps = captureCosmosGridSnaps({
			friends,
			driftStates,
			cam,
			worldW,
			worldH,
			stageW,
			stageH,
		});
		isGathering = true;
		viewMode = "grid";
		tntFx.preloadMcTntAudio();
		tntFx.scheduleSpritePrebuild(isMobile);
		await svelteTick();
		if (!stageEl) {
			isGathering = false;
			return;
		}

		const anims = animateGridGather({ stageEl, snaps, stageH, isMobile });
		gatherAnims = anims;
		await Promise.allSettled(anims.map((a) => a.finished));
		if (gatherAnims === anims) {
			gatherAnims = [];
			isGathering = false;
		}
	}

	function startTntGridToCosmos(): void {
		if (prefersReducedMotion) {
			viewMode = "cosmos";
			return;
		}
		syncFxCanvasSize();
		cancelGatherAnims();
		hoveredIndex = null;

		const navEl = document.querySelector<HTMLElement>(
			'header[class*="sticky"], body > header',
		);
		const navBottom = navEl
			? Math.max(0, Math.round(navEl.getBoundingClientRect().bottom))
			: 60;
		const btnRect = viewToggleBtnEl?.getBoundingClientRect();
		const originVx = btnRect
			? clamp(btnRect.right + 18, 56, fxW - 56)
			: fxW * 0.78;
		// Start tucked just underneath the top Tab bar so the TNT emerges smoothly out from behind it
		const originVy = navBottom - 34;

		tntVisual = tntFx.startPriming(fxW, fxH, isMobile, {
			startX: originVx - fxW / 2,
			startY: originVy - fxH / 2,
			clipTop: navBottom,
		});
		resumeLoop();
	}

	function detonateTntIntoCosmos(): void {
		syncFxCanvasSize();
		const cardOrigins = applyTntDetonationScatter({
			stageEl,
			driftStates,
			cam,
			worldW,
			worldH,
			stageW,
			stageH,
			fxW,
			fxH,
		});
		cam = cam;
		tagRecallTargets.clear();
		paused = false;
		viewMode = "cosmos";
		void svelteTick().then(() => applyDriftTransforms());
		tntVisual = tntFx.triggerExplosion(fxW, fxH, isMobile, cardOrigins);
	}

	function toggleViewMode(): void {
		env.settleEntranceNow();
		if (tntVisual.phase === "priming" || isGathering) return;
		if (card3d.pickedIndex !== null) {
			resetCard3DToIdle(card3d);
			card3d = card3d;
		}
		if (viewMode === "cosmos") void transitionCosmosToGrid();
		else startTntGridToCosmos();
	}

	function drawStarfield(nowSec: number, dt: number): void {
		if (!starCtx) return;
		drawStarfieldFrame(starCtx, stars, shootingStars, {
			stageW,
			stageH,
			camX: cam.camX,
			camY: cam.camY,
			camZoom: cam.camZoom,
			pointerNormX,
			pointerNormY,
			isMobile,
			isDarkTheme,
			prefersReducedMotion,
			paused,
			nowSec,
			dt,
		});
	}

	function tick(ts: number): void {
		if (
			!isDocumentVisible ||
			(!isStageVisible &&
				tntVisual.phase === "idle" &&
				card3d.pickedIndex === null)
		) {
			rafId = 0;
			lastTs = 0;
			return;
		}
		if (!lastTs) lastTs = ts;
		const dt = Math.min(0.04, Math.max(0.001, (ts - lastTs) / 1000));
		lastTs = ts;
		const physDt = Math.min(dt, 0.033);

		const cameraMoved = stepCameraRig(cam, driftStates, {
			dt,
			physDt,
			viewMode,
			pickedIndex: card3d.pickedIndex,
			isPinching: isPinchingSky,
			isPanningSky,
			stageW,
			stageH,
			worldW,
			worldH,
		});
		if (cameraMoved) cam = cam;

		if (starCtx) {
			const throttleStars =
				isMobile && viewMode === "grid" && tntVisual.phase === "idle";
			if (!throttleStars || (starFrameSkip = (starFrameSkip + 1) & 1) === 0) {
				drawStarfield(ts / 1000, throttleStars ? dt * 2 : dt);
			}
		}

		if (
			tntFx.stepFrame({
				dt,
				fxW,
				fxH,
				isMobile,
				fxCtx,
				skyLayerEl,
				onDetonate: detonateTntIntoCosmos,
			})
		) {
			tntVisual = { ...tntFx.visual };
		}

		if (
			viewMode === "cosmos" &&
			driftStates.length > 0 &&
			!prefersReducedMotion
		) {
			const changed = stepDriftPhysics(driftStates, tagRecallTargets, {
				physDt,
				worldW,
				worldH,
				camRigAx: cam.camRigAx,
				camRigAy: cam.camRigAy,
				paused,
				pickedIndex: card3d.pickedIndex,
				isPanningSky,
				isPinching: isPinchingSky,
				hoveredIndex,
				isMobile,
			});
			if (changed || cameraMoved) applyDriftTransforms();
		} else if (cameraMoved && viewMode === "cosmos") {
			applyDriftTransforms();
		}

		if (card3d.pickedIndex !== null) {
			stepCard3DPhysics(card3d, dt);
			card3d = card3d;
		}
		rafId = requestAnimationFrame(tick);
	}

	function computeAnchor(
		index: number,
		forReturn: boolean,
		sourceEl?: HTMLElement | null,
	) {
		return resolveCardAnchor({
			index,
			forReturn,
			sourceEl,
			backdropEl,
			stageEl,
			viewMode,
			driftStates,
			friends,
			selectedTag,
			hoveredIndex,
			pickedCardW: card3d.pickedCardW,
			camX: cam.camX,
			camY: cam.camY,
			camZoom: cam.camZoom,
			worldW,
			worldH,
			stageW,
			stageH,
		});
	}

	function pickUpCard(index: number, sourceEl?: HTMLElement | null): void {
		env.settleEntranceNow();
		cam.camVx = 0;
		cam.camVy = 0;
		cam.camFocusTarget = null;
		cam.camZoomTarget = cam.camZoom;
		bringCardToFront(index);
		updatePickedDimensions();
		startCardPickup(
			card3d,
			index,
			computeAnchor(index, false, sourceEl),
			getViewportCenterForBackdrop(backdropEl),
			prefersReducedMotion,
		);
		card3d = card3d;
		if (!prefersReducedMotion) resumeLoop();
	}

	function releaseCard(): void {
		if (card3d.pickedIndex === null || card3d.pickupPhase === "closing") return;
		card3d.isDragging = false;
		card3d.pendingAutoLevel = false;
		card3d.autoLeveling = false;
		hoveredIndex = null;
		if (prefersReducedMotion) {
			resetCard3DToIdle(card3d);
			card3d = card3d;
			return;
		}
		const meta = startCardRelease(
			card3d,
			computeAnchor(card3d.pickedIndex, true),
		);
		closeDuration = meta.closeDuration;
		closeStartGlare = meta.closeStartGlare;
		card3d = card3d;
	}

	function openCardInstantly(index: number): void {
		if (index < 0 || index >= friends.length) return;
		cam.camVx = 0;
		cam.camVy = 0;
		cam.camFocusTarget = null;
		cam.camZoomTarget = cam.camZoom;
		bringCardToFront(index);
		updatePickedDimensions();

		if (viewMode === "cosmos" && driftStates[index]) {
			const d = driftStates[index];
			const dx = wrapDelta(d.x - cam.camX, worldW);
			const dy = wrapDelta(d.y - cam.camY, worldH);
			const sx = stageW / 2 + dx * cam.camZoom;
			const sy = stageH / 2 + dy * cam.camZoom;
			if (sx < 80 || sx > stageW - 80 || sy < 80 || sy > stageH - 80) {
				cam.camX = d.x;
				cam.camY = d.y;
				cam.camTargetX = d.x;
				cam.camTargetY = d.y;
				cam.camVelX = 0;
				cam.camVelY = 0;
				cam = cam;
			}
			applyDriftTransforms();
		}

		openCardAtRest(
			card3d,
			index,
			computeAnchor(index, false, null),
			getViewportCenterForBackdrop(backdropEl),
		);
		card3d = card3d;
	}

	function handleDriftCardClick(idx: number, el: HTMLElement): void {
		if (skyGestures.consumeSuppressedClick()) return;
		pickUpCard(idx, el);
	}

	function handleStageMouseMove(e: MouseEvent): void {
		if (!stageEl) return;
		const rect = stageEl.getBoundingClientRect();
		pointerNormX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
		pointerNormY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
	}

	function handleKeydown(e: KeyboardEvent): void {
		if (warpPortal && e.key === "Escape") {
			e.preventDefault();
			warpController.cancelWarp();
			return;
		}
		if (applyPhase !== "idle" && e.key === "Escape") {
			e.preventDefault();
			applyModalRef?.close();
			return;
		}
		if (card3d.pickedIndex !== null && e.key === "Escape") {
			e.preventDefault();
			releaseCard();
		}
	}

	function resumeLoop(): void {
		if (rafId !== 0 || typeof requestAnimationFrame !== "function") return;
		if (env.isThemeTransitioning()) return;
		if (
			!env.isEntranceSettled() &&
			tntVisual.phase === "idle" &&
			card3d.pickedIndex === null &&
			!warpPortal
		) {
			return;
		}
		if (
			!isDocumentVisible ||
			(!isStageVisible &&
				tntVisual.phase === "idle" &&
				card3d.pickedIndex === null)
		) {
			return;
		}
		lastTs = 0;
		rafId = requestAnimationFrame(tick);
	}

	function syncFxCanvasSize(): void {
		if (typeof window === "undefined" || !fxCanvasEl) return;
		const res = syncFxCanvas(fxCanvasEl, isMobile, fxCtx);
		fxW = res.fxW;
		fxH = res.fxH;
		fxCtx = res.fxCtx;
	}

	function syncSize(): void {
		const measureEl = bgViewportEl || stageEl;
		if (!canvasEl || !measureEl) return;
		const m = measureStarfieldCanvas(
			canvasEl,
			measureEl,
			stageW,
			stageH,
			starCtx,
		);
		isMobile = m.isMobile;
		stageW = m.stageW;
		stageH = m.stageH;
		starCtx = m.starCtx;
		if (m.sizeChanged) stars = createStars(stageW, stageH, isMobile);

		if (tntVisual.phase !== "idle" || tntVisual.fxHasContent) {
			syncFxCanvasSize();
		}
		if (driftStates.length === 0) {
			const init = initDriftWorld(friends, stageW, stageH);
			worldW = init.worldW;
			worldH = init.worldH;
			cam = init.cam;
			driftStates = init.driftStates;
			topZOrder = 15;
		}
		updatePickedDimensions();
		if (card3d.pickedIndex !== null && card3d.pickupPhase === "open") {
			const vc = getViewportCenterForBackdrop(backdropEl);
			card3d.openCenterX = vc.cx;
			card3d.openCenterY = vc.cy;
			card3d.cardPosX = vc.cx;
			card3d.cardPosY = vc.cy;
			card3d.cardScale = 1;
			card3d = card3d;
		}
		if (starCtx && !env.isEntranceSettled()) {
			drawStarfield(performance.now() / 1000, 0);
		}
		if (viewMode === "cosmos") {
			void svelteTick().then(() => applyDriftTransforms());
		}
	}

	onMount(() => {
		dnsPrefetchOrigins(friends.map((f) => resolveHref(f.siteurl)));
		const cleanup = env.mount();
		return () => {
			cleanup();
			cancelAnimationFrame(rafId);
			rafId = 0;
		};
	});

	onDestroy(() => {
		warpController.dispose();
		cancelGatherAnims();
		tntFx.dispose();
		if (typeof cancelAnimationFrame === "function") {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
	});
</script>

<!-- Fullscreen Starry Cosmos Stage -->
<!-- svelte-ignore a11y-no-static-element-interactions -->
<section
	bind:this={stageEl}
	on:mousemove={handleStageMouseMove}
	aria-label="星空友链展示区"
	class="star-cosmos relative flex-1 w-full overflow-x-clip select-none flex flex-col justify-between"
	class:is-mobile-cosmos={isMobile}
>
	<FriendsCosmosStage
		{friends}
		{driftStates}
		{viewMode}
		{isMobile}
		{driftBoxW}
		{driftBoxH}
		camZoom={cam.camZoom}
		{nebulaShiftX1}
		{nebulaShiftY1}
		{nebulaShiftX2}
		{nebulaShiftY2}
		{nebulaScale}
		{isPanningSky}
		isPinching={isPinchingSky}
		bind:hoveredIndex
		bind:bgViewportEl
		bind:canvasEl
		bind:skyLayerEl
		bind:driftCardEls
		onWheel={skyGestures.handleWheel}
		onPointerDown={skyGestures.handlePointerDown}
		onPointerMove={skyGestures.handlePointerMove}
		onPointerUp={skyGestures.handlePointerUp}
		onDriftCardClick={handleDriftCardClick}
		onBringCardToFront={bringCardToFront}
	/>

	<FriendsHud
		{title}
		{description}
		{allTags}
		{selectedTag}
		{viewMode}
		{paused}
		tntPhase={tntVisual.phase}
		{isGathering}
		{hasApplySection}
		{applyPhase}
		camZoom={cam.camZoom}
		{zoomPercent}
		bind:applyBtnEl
		bind:viewToggleBtnEl
		onSelectTag={selectTag}
		onTogglePause={() => (paused = !paused)}
		onToggleViewMode={toggleViewMode}
		onOpenApply={() => applyModalRef?.open()}
		onStepZoom={stepZoom}
		onResetZoom={resetZoom}
	/>

	{#if viewMode === "grid"}
		<FriendsGrid
			{friends}
			{filteredIndices}
			{isGathering}
			{pickedIndex}
			onPickCard={pickUpCard}
		/>
	{/if}

	<MinecraftTntOverlay tnt={tntVisual} bind:fxCanvasEl />

	{#if pickedIndex !== null && pickedFriend}
		<Card3DInspector
			{pickedFriend}
			{pickedAccent}
			{thicknessSlices}
			{card3d}
			{pickedCardH}
			{closeStartGlare}
			{closeDuration}
			{isBackFacing}
			{isCardRestingFlat}
			bind:backdropEl
			onRelease={releaseCard}
			onBackdropPointerMove={card3dPointer.handleBackdropPointerMove}
			onCardPointerDown={card3dPointer.handleCardPointerDown}
			onCardPointerMove={card3dPointer.handleCardPointerMove}
			onCardPointerUp={card3dPointer.handleCardPointerUp}
			onVisitClick={warpController.handleVisitClick}
		/>
	{/if}

	{#if hasApplySection}
		<ApplyFriendModal
			bind:this={applyModalRef}
			bind:applyPhase
			{applyBtnEl}
			{prefersReducedMotion}
		>
			<slot />
		</ApplyFriendModal>
	{/if}

	{#if warpPortal}
		<WarpPortalOverlay
			{warpPortal}
			onCancel={warpController.cancelWarp}
			onLaunch={warpController.launchWarp}
		/>
	{/if}
</section>

<style>
	.star-cosmos {
		background:
			radial-gradient(ellipse 80% 55% at 50% 0%, #171625 0%, #0d0d15 55%, #08080d 100%);
	}

	:global(html:not(.dark)) .star-cosmos {
		background:
			radial-gradient(ellipse 85% 58% at 50% 0%, #fffdf9 0%, #f6f0e8 54%, #ede5da 100%);
	}
</style>
