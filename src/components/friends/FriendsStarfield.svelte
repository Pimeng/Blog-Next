<script lang="ts">
	import { onDestroy, onMount, tick as svelteTick } from "svelte";
	import { flip } from "svelte/animate";
	import { cubicOut } from "svelte/easing";
	import { scale } from "svelte/transition";
	import {
		dnsPrefetchOrigins,
		prewarmExternalUrl,
	} from "@/utils/page-preloader";

	export interface StarFriend {
		title: string;
		imgurl: string;
		desc: string;
		siteurl: string;
		tags?: string[];
		accent?: {
			main: string;
			soft: string;
		};
	}

	export let friends: StarFriend[] = [];
	export let title = "友情链接";
	export let description = "与优秀的朋友们一起成长";
	export let hasApplySection = true;

	interface DriftState {
		x: number;
		y: number;
		vx: number;
		vy: number;
		mass: number;
		// Independent X / Y virtual null-object lag offsets & velocities (AE Separate-Dimensions feel)
		nullX: number;
		nullY: number;
		nullVx: number;
		nullVy: number;
		tiltX: number;
		tiltY: number;
		heading: number;
		speed: number;
		wanderFreq: number;
		wanderPhase: number;
		tiltPhase: number;
		baseTilt: number;
		depth: number;
		baseOpacity: number;
		zOrder: number;
		driftTime: number;
		resumeRamp: number;
		renderTilt: number;
		blastVx: number;
		blastVy: number;
		blastSpin: number;
		blastScaleRatio: number;
		accent: string;
		accentSoft: string;
	}

	interface McExplosionSprite {
		kind: "explosion" | "poof" | "smoke";
		x: number;
		y: number;
		vx: number;
		vy: number;
		size: number;
		variant: number;
		flipX: boolean;
		flipY: boolean;
		delay: number;
		life: number;
		maxLife: number;
		drag: number;
		gravity: number;
	}

	interface StarDot {
		x: number;
		y: number;
		r: number;
		depth: number;
		alpha: number;
		twinkleSpeed: number;
		twinklePhase: number;
		color: string;
		lightColor: string;
	}

	interface ShootingStar {
		x: number;
		y: number;
		vx: number;
		vy: number;
		len: number;
		life: number;
		maxLife: number;
	}

	interface CardAnchor {
		x: number;
		y: number;
		scale: number;
		rotZ: number;
		opacity: number;
	}

	// Exact matched card aspect ratio (340x168 = 2.0238:1)
	// Drifting card uses native 340x168 (scale ~0.59-0.81 at 100% zoom -> zero downscale aliasing)
	// Picked-up 3D card sizes natively to exact viewport pixels (scale=1.0 when open, no will-change lock -> razor-sharp!)
	const DRIFT_CARD_W = 340;
	const DRIFT_CARD_H = 168;
	const CARD_ASPECT = DRIFT_CARD_W / DRIFT_CARD_H;
	const DRIFT_BASE_SCALE = 0.82; // ~279px wide at depth=1.0, zoom=1.0 (scale 0.65-0.87 -> ultra-crisp!)
	const MIN_ZOOM = 0.55;
	const MAX_ZOOM = 2.15;

	// 17 densely-packed (0.5px step) borderless solid Z-slices (-4.0px .. +4.0px) between back (-4.5px) & front (+4.5px)
	// Sub-pixel spacing + borderless continuous color ramp eliminates all Moire banding on rounded corners!
	const CARD_THICKNESS_SLICES_DESKTOP = [
		{ z: -4.0, tone: "edge" },
		{ z: -3.5, tone: "edge" },
		{ z: -3.0, tone: "edge" },
		{ z: -2.5, tone: "mid" },
		{ z: -2.0, tone: "mid" },
		{ z: -1.5, tone: "mid" },
		{ z: -1.0, tone: "glow" },
		{ z: -0.5, tone: "glow" },
		{ z: 0, tone: "core" },
		{ z: 0.5, tone: "glow" },
		{ z: 1.0, tone: "glow" },
		{ z: 1.5, tone: "mid" },
		{ z: 2.0, tone: "mid" },
		{ z: 2.5, tone: "mid" },
		{ z: 3.0, tone: "edge" },
		{ z: 3.5, tone: "edge" },
		{ z: 4.0, tone: "edge" },
	] as const;

	// Mobile-friendly 5-slice slab reduces 3D overdraw by ~70% while keeping clear metallic edge thickness
	const CARD_THICKNESS_SLICES_MOBILE = [
		{ z: -3.5, tone: "edge" },
		{ z: -1.75, tone: "mid" },
		{ z: 0, tone: "core" },
		{ z: 1.75, tone: "mid" },
		{ z: 3.5, tone: "edge" },
	] as const;

	const ACCENT_PALETTE: Record<string, { main: string; soft: string }> = {
		Blog: { main: "#ee7c37", soft: "rgba(238, 124, 55, 0.22)" },
		Homepage: { main: "#52bfa6", soft: "rgba(82, 191, 166, 0.22)" },
		Download: { main: "#74add9", soft: "rgba(116, 173, 217, 0.22)" },
		System: { main: "#e87a86", soft: "rgba(232, 122, 134, 0.22)" },
		Default: { main: "#eab24e", soft: "rgba(234, 178, 78, 0.22)" },
	};

	const FALLBACK_ACCENTS = [
		{ main: "#ee7c37", soft: "rgba(238, 124, 55, 0.22)" },
		{ main: "#52bfa6", soft: "rgba(82, 191, 166, 0.22)" },
		{ main: "#74add9", soft: "rgba(116, 173, 217, 0.22)" },
		{ main: "#eab24e", soft: "rgba(234, 178, 78, 0.22)" },
		{ main: "#e87a86", soft: "rgba(232, 122, 134, 0.22)" },
	];

	function getFriendAccent(friend: StarFriend, idx: number) {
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

	function formatHost(siteurl: string): string {
		return siteurl
			.replace(/^https?:\/\//, "")
			.replace(/^\/\//, "")
			.replace(/\/$/, "");
	}

	function resolveHref(siteurl: string): string {
		if (siteurl.startsWith("//")) return `https:${siteurl}`;
		if (/^https?:\/\//.test(siteurl)) return siteurl;
		return `https://${siteurl}`;
	}

	function isLatinOnly(text?: string): boolean {
		if (!text) return false;
		const trimmed = text.trim();
		return (
			/[A-Za-z]/.test(trimmed) &&
			!/[\u3000-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/.test(trimmed)
		);
	}

	function getTitleFontEm(rawTitle: string): string {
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

	function clamp(val: number, min: number, max: number): number {
		return Math.max(min, Math.min(max, val));
	}

	function posMod(n: number, m: number): number {
		return ((n % m) + m) % m;
	}

	function wrapDelta(val: number, span: number): number {
		let r = posMod(val, span);
		if (r > span / 2) r -= span;
		return r;
	}

	function mulberry32(seed: number) {
		let a = seed >>> 0;
		return () => {
			a |= 0;
			a = (a + 0x6d2b79f5) | 0;
			let t = Math.imul(a ^ (a >>> 15), 1 | a);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}

	function nonPassiveWheel(node: HTMLElement, handler: (e: WheelEvent) => void) {
		node.addEventListener("wheel", handler, { passive: false });
		return {
			destroy() {
				node.removeEventListener("wheel", handler);
			},
		};
	}

	// Filter & View States + View-Switch Transition (Gather & Minecraft TNT Blast!)
	let selectedTag = "all";
	let viewMode: "cosmos" | "grid" = "cosmos";
	let paused = false;
	let isDarkTheme = true;
	let hoveredIndex: number | null = null;
	let prefersReducedMotion = false;

	let isGathering = false;
	let gatherAnims: Animation[] = [];
	let tntPhase: "idle" | "priming" | "exploding" = "idle";
	let tntElapsed = 0;
	const TNT_PRIME_DURATION = 0.92;
	let tntFlashWhite = false;
	let tntScale = 1;
	let tntPosX = 0;
	let tntPosY = 0;
	let tntRotX = -24;
	let tntRotY = 35;
	let tntRotZ = 0;
	let tntJitterX = 0;
	let tntJitterY = 0;
	let tntShadowOpacity = 0;
	let tntShadowScale = 1;
	let tntSparkAccum = 0;
	let blastFlashAlpha = 0;
	let blastShakeElapsed = 0;
	let blastShakeActive = false;
	let shakeX = 0;
	let shakeY = 0;
	let mcParticles: McExplosionSprite[] = [];
	let explosionFrames: HTMLCanvasElement[][] = [];
	let poofFrames: HTMLCanvasElement[] = [];
	let smokeFrames: HTMLCanvasElement[] = [];
	let fxCanvasEl: HTMLCanvasElement;
	let fxCtx: CanvasRenderingContext2D | null = null;
	let fxHasContent = false;
	let fxW = 1440;
	let fxH = 780;
	let spriteBuildIdleId: number | null = null;
	let spriteBuildDone = false;
	let spriteBuildNextVariant = 0;
	let spriteBuildNextFrame = 0;
	let spriteBuildLobesCache: Array<{ x: number; y: number; r: number; phase: number }> | null = null;
	let spriteBuildDitherCache: Float32Array | null = null;
	let spriteBuildSmoothErodeCache: Float32Array | null = null;
	const MC_FUSE_URL = "/assets/audio/mc-fuse.mp3";
	const MC_EXPLODE_URLS = [
		"/assets/audio/mc-explode1.mp3",
		"/assets/audio/mc-explode2.mp3",
		"/assets/audio/mc-explode3.mp3",
		"/assets/audio/mc-explode4.mp3",
	];
	let tntAudioCtx: AudioContext | null = null;
	let mcFuseBuffer: AudioBuffer | null = null;
	let mcExplodeBuffers: Array<AudioBuffer | null> = [null, null, null, null];
	let mcAudioPreloadStarted = false;
	let activeFuseSource: AudioBufferSourceNode | null = null;
	let activeFuseEl: HTMLAudioElement | null = null;

	// Container, Starfield Canvas & 2D Roaming Camera + Zoom
	let isMobile = false;
	let isStageVisible = true;
	let isDocumentVisible = true;
	let starFrameSkip = 0;
	let stageEl: HTMLDivElement;
	let bgViewportEl: HTMLDivElement;
	let skyLayerEl: HTMLDivElement;
	let backdropEl: HTMLDivElement;
	let canvasEl: HTMLCanvasElement;
	let starCtx: CanvasRenderingContext2D | null = null;
	let driftCardEls: Array<HTMLButtonElement | null> = [];
	let stageW = 1440;
	let stageH = 780;
	let worldW = 2200;
	let worldH = 1220;

	let camX = 0;
	let camY = 0;
	// Indirect virtual joystick / null-object rig targets (X & Y decoupled)
	let camTargetX = 0;
	let camTargetY = 0;
	let camVelX = 0;
	let camVelY = 0;
	let camRigAx = 0;
	let camRigAy = 0;
	let camVx = 0;
	let camVy = 0;
	let camZoom = 1;
	let camZoomTarget = 1;
	let cardLod = 1; // 2-tier exact-integer LOD (1.0=340x205 -> 1.6=544x328 when zoomed in) keeps GPU scale crisp!
	let zoomAnchorX = 720;
	let zoomAnchorY = 390;
	let camFocusTarget: { x: number; y: number; cardIndex?: number } | null = null;
	let lastTagFocusIdx: number | null = null;
	const tagRecallTargets = new Map<number, { tx: number; ty: number }>();

	// Multi-Touch Pinch & Single-Pointer Sky Panning State
	const activePointers = new Map<number, { x: number; y: number }>();
	let isSkyPointerDown = false;
	let isPanningSky = false;
	let isPinching = false;
	let skyPointerId = -1;
	let panStartX = 0;
	let panStartY = 0;
	let panLastX = 0;
	let panLastY = 0;
	let panLastTs = 0;
	let lastPinchDist = 0;
	let lastPinchMidX = 0;
	let lastPinchMidY = 0;
	let suppressNextCardClick = false;

	let driftStates: DriftState[] = [];
	let topZOrder = 20;
	let stars: StarDot[] = [];
	let shootingStars: ShootingStar[] = [];
	let pointerNormX = 0;
	let pointerNormY = 0;
	let rafId = 0;
	let lastTs = 0;

	// Picked-Up 3D Card Seamless Flight + Spring Physics
	let pickedIndex: number | null = null;
	let pickupPhase: "idle" | "entering" | "open" | "closing" = "idle";
	let animElapsed = 0;
	const ENTER_DURATION = 0.44;
	let closeDuration = 0.4;

	// Captured exact viewport-local center coordinates & native picked card dimensions
	let pickedCardW = 835;
	let pickedCardH = 503;
	let originX = 0;
	let originY = 0;
	let openCenterX = 720;
	let openCenterY = 450;
	let originScale = 0.3;
	let originRotZ = 0;
	let originOpacity = 1;
	let flightDirY = 1;
	let enterArcLift = 0;
	let enterSpringP = 0;
	let enterSpringV = 0;

	// Live interpolated 3D transform state (center coordinates relative to fixed backdrop top-left)
	let cardPosX = 720;
	let cardPosY = 450;
	let cardScale = 1;
	let cardRotZ = 0;
	let cardOpacity = 1;
	let rotX = 0;
	let rotY = 0;
	let velX = 0;
	let velY = 0;
	let backdropAlpha = 0;

	// Closing snapshot + live target
	let closeStartPosX = 0;
	let closeStartPosY = 0;
	let closeStartScale = 1;
	let closeStartRotZ = 0;
	let closeStartOpacity = 1;
	let closeStartRotX = 0;
	let closeStartRotY = 0;
	let closeTargetPosX = 0;
	let closeTargetPosY = 0;
	let closeTargetScale = DRIFT_BASE_SCALE;
	let closeTargetRotZ = 0;
	let closeTargetOpacity = 1;
	let closeTargetRotY = 0;
	let closeNeedsFlip = false;
	let closeStartBackdrop = 1;
	let closeStartGlare = 1;
	let closeArcLift = 0;
	let closeBankDir = 1;
	let closeSpringP = 0;
	let closeSpringV = 0;

	// Drag & Velocity-Continuous Spring Auto-Leveling
	interface DragSample {
		t: number;
		vy: number;
		vx: number;
		speedPx: number;
	}
	let isDragging = false;
	let lastPointerX = 0;
	let lastPointerY = 0;
	let lastPointerTs = 0;
	let dragSamples: DragSample[] = [];
	let glareX = 48;
	let glareY = 32;
	let releaseElapsed = 0;
	let pendingAutoLevel = false;
	let autoLeveling = false;
	let levelTargetY = 0;
	const AUTO_LEVEL_DELAY = 0.26;

	$: thicknessSlices = isMobile
		? CARD_THICKNESS_SLICES_MOBILE
		: CARD_THICKNESS_SLICES_DESKTOP;

	$: allTags = [...new Set(friends.flatMap((f) => f.tags || []))].sort();

	function matchesTag(friend: StarFriend): boolean {
		return selectedTag === "all" || Boolean(friend.tags?.includes(selectedTag));
	}

	$: filteredIndices = friends
		.map((f, idx) =>
			selectedTag === "all" || Boolean(f.tags?.includes(selectedTag)) ? idx : -1,
		)
		.filter((idx) => idx >= 0);

	$: pickedFriend = pickedIndex !== null ? friends[pickedIndex] : null;
	$: if (pickedFriend && typeof window !== "undefined") {
		prewarmExternalUrl(resolveHref(pickedFriend.siteurl));
	}
	$: pickedAccent =
		pickedIndex !== null && pickedFriend
			? getFriendAccent(pickedFriend, pickedIndex)
			: FALLBACK_ACCENTS[0];

	$: normY = posMod(rotY, 360);
	$: isBackFacing = normY > 90 && normY < 270;
	$: isCardRestingFlat =
		pickupPhase === "open" &&
		!isDragging &&
		!autoLeveling &&
		Math.abs(velX) < 0.5 &&
		Math.abs(velY) < 0.5 &&
		Math.abs(rotX) < 0.05 &&
		(normY < 0.05 || Math.abs(normY - 180) < 0.05 || Math.abs(normY - 360) < 0.05);
	$: zoomPercent = Math.round(camZoom * 100);
	$: if (camZoom >= 1.28 && cardLod !== 1.6) {
		cardLod = 1.6;
	} else if (camZoom <= 1.18 && cardLod !== 1) {
		cardLod = 1;
	}
	$: driftBoxW = Math.round(DRIFT_CARD_W * cardLod);
	$: driftBoxH = Math.round(DRIFT_CARD_H * cardLod);
	$: if (
		viewMode === "cosmos" &&
		driftStates.length > 0 &&
		(selectedTag || hoveredIndex !== undefined || pickedIndex !== undefined || cardLod)
	) {
		void svelteTick().then(() => applyDriftCardTransforms());
	}

	// Smooth continuous nebula parallax (never wraps abruptly and never shrinks inside viewport at low zoom)
	$: nebulaShiftX1 = Math.sin(-camX * 0.0014) * 95;
	$: nebulaShiftY1 = Math.sin(-camY * 0.0014) * 75;
	$: nebulaShiftX2 = Math.cos(-camX * 0.0019 + 0.8) * 120;
	$: nebulaShiftY2 = Math.cos(-camY * 0.0019 + 0.5) * 90;
	$: nebulaScale = 1 + (camZoom - MIN_ZOOM) * 0.12;

	function getViewportCenter(): { cx: number; cy: number } {
		if (backdropEl) {
			const b = backdropEl.getBoundingClientRect();
			return { cx: b.width / 2, cy: b.height / 2 };
		}
		if (typeof document !== "undefined") {
			return {
				cx: document.documentElement.clientWidth / 2,
				cy: document.documentElement.clientHeight / 2,
			};
		}
		return { cx: 720, cy: 450 };
	}

	function updatePickedDimensions() {
		if (typeof document === "undefined") return;
		const vw = document.documentElement.clientWidth || window.innerWidth;
		const vh = document.documentElement.clientHeight || window.innerHeight;
		// Keep even integer dimensions so cardPosX - pickedCardW/2 lands on exact integer pixels (zero 0.5px snap!)
		const w =
			Math.round(
				Math.min(vw * 0.92, Math.max(600, vw * 0.58), vh * 0.7 * CARD_ASPECT) / 2,
			) * 2;
		pickedCardW = w;
		pickedCardH = Math.round(w / CARD_ASPECT / 2) * 2;
	}

	function getCardScreenPos(d: DriftState): {
		sx: number;
		sy: number;
		seamFade: number;
	} {
		const dx = wrapDelta(d.x - camX, worldW);
		const dy = wrapDelta(d.y - camY, worldH);
		const marginX = Math.max(0, worldW / 2 - Math.abs(dx));
		const marginY = Math.max(0, worldH / 2 - Math.abs(dy));
		const seamFade = Math.min(1, marginX / 48, marginY / 48);
		return {
			sx: stageW / 2 + dx * camZoom,
			sy: stageH / 2 + dy * camZoom,
			seamFade,
		};
	}

	function applyZoomAtPoint(newZoom: number, anchorX: number, anchorY: number) {
		const clamped = clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
		if (Math.abs(clamped - camZoom) < 0.00001) return;
		const oldZ = camZoom;
		const ox = anchorX - stageW / 2;
		const oy = anchorY - stageH / 2;
		// Keep the world point directly under (anchorX, anchorY) fixed on screen
		const shiftX = ox / oldZ - ox / clamped;
		const shiftY = oy / oldZ - oy / clamped;
		camX += shiftX;
		camY += shiftY;
		camTargetX += shiftX;
		camTargetY += shiftY;
		camZoom = clamped;
	}

	function resetZoom() {
		zoomAnchorX = stageW / 2;
		zoomAnchorY = stageH / 2;
		camZoomTarget = 1;
	}

	function stepZoom(factor: number) {
		zoomAnchorX = stageW / 2;
		zoomAnchorY = stageH / 2;
		camFocusTarget = null;
		camZoomTarget = clamp(camZoomTarget * factor, MIN_ZOOM, MAX_ZOOM);
	}

	function selectTag(tag: string) {
		settleEntranceNow();
		const isSameTag = selectedTag === tag;
		selectedTag = tag;
		camFocusTarget = null;
		tagRecallTargets.clear();

		if (tag === "all") {
			lastTagFocusIdx = null;
			return;
		}
		if (viewMode !== "cosmos" || driftStates.length === 0) {
			return;
		}
		const matching = friends
			.map((f, idx) => (f.tags?.includes(tag) ? idx : -1))
			.filter((idx) => idx >= 0);
		if (matching.length === 0) return;

		// Bring matched cards above dimmed non-matching cards
		for (const idx of matching) {
			bringCardToFront(idx);
		}

		const safeZoom = Math.max(camZoom, 0.5);
		const cardHalfW = (DRIFT_CARD_W * camZoom) / 2;
		const cardHalfH = (DRIFT_CARD_H * camZoom) / 2;
		const topSafe = isMobile ? 150 : 128;
		const bottomSafe = 44;
		const sideSafe = 24;

		const isComfortableInView = (d: DriftState) => {
			const { sx, sy } = getCardScreenPos(d);
			return (
				sx > cardHalfW + sideSafe &&
				sx < stageW - cardHalfW - sideSafe &&
				sy > topSafe + cardHalfH &&
				sy < stageH - cardHalfH - bottomSafe
			);
		};

		const inView: number[] = [];
		const outOfView: number[] = [];
		for (const idx of matching) {
			const d = driftStates[idx];
			if (!d) continue;
			if (isComfortableInView(d)) {
				inView.push(idx);
			} else {
				outOfView.push(idx);
			}
		}

		// Pull out-of-view matching cards smoothly toward the viewport with generous non-overlapping spacing
		if (outOfView.length > 0 && !prefersReducedMotion) {
			const centerX = camX;
			const centerY = camY + ((topSafe - bottomSafe) * 0.5) / safeZoom;
			const maxOffX = Math.max(
				120,
				(stageW / 2 - cardHalfW - sideSafe - 12) / safeZoom,
			);
			const maxOffY = Math.max(
				90,
				((stageH - topSafe - bottomSafe) / 2 - cardHalfH - 12) / safeZoom,
			);

			// Generous separation larger than card dimensions (340x205) so cards never pile up
			const sepX = DRIFT_CARD_W + 42;
			const sepY = DRIFT_CARD_H + 34;

			const occupied: Array<{ ox: number; oy: number }> = inView.map((idx) => {
				const d = driftStates[idx];
				return {
					ox: wrapDelta(d.x - centerX, worldW),
					oy: wrapDelta(d.y - centerY, worldH),
				};
			});

			// Sort out-of-view cards by distance so closer ones claim inner slots naturally
			outOfView.sort((a, b) => {
				const da = driftStates[a];
				const db = driftStates[b];
				const distA =
					wrapDelta(da.x - centerX, worldW) ** 2 +
					wrapDelta(da.y - centerY, worldH) ** 2;
				const distB =
					wrapDelta(db.x - centerX, worldW) ** 2 +
					wrapDelta(db.y - centerY, worldH) ** 2;
				return distA - distB;
			});

			const goldenAngle = 2.39996323;
			const edgeRadiusX = (stageW / 2 + cardHalfW + 60) / safeZoom;
			const edgeRadiusY = (stageH / 2 + cardHalfH + 60) / safeZoom;

			outOfView.forEach((idx, k) => {
				const d = driftStates[idx];
				let bestOx = 0;
				let bestOy = 0;

				if (occupied.length === 0) {
					bestOx = (Math.random() - 0.5) * Math.min(48, maxOffX * 0.3);
					bestOy = (Math.random() - 0.5) * Math.min(32, maxOffY * 0.3);
				} else {
					let foundCleanSlot = false;
					let bestScore = -Infinity;

					// Search inner viewport first; if viewport is comfortably full, expand smoothly into outer orbit rings
					const rings = [1.0, 1.45, 1.9, 2.35];
					for (const ringScale of rings) {
						const limX = maxOffX * ringScale;
						const limY = maxOffY * ringScale;
						const candidates = 48;

						for (let c = 0; c < candidates; c++) {
							const frac = (c + 0.5) / candidates;
							const r =
								ringScale === 1.0
									? Math.sqrt(frac)
									: 0.72 + 0.28 * Math.sqrt(frac);
							const theta = (c + k * 7) * goldenAngle;
							const ox = Math.cos(theta) * limX * r;
							const oy = Math.sin(theta) * limY * r;

							let minNormDist = Infinity;
							for (const o of occupied) {
								const nd = Math.hypot((ox - o.ox) / sepX, (oy - o.oy) / sepY);
								if (nd < minNormDist) minNormDist = nd;
							}

							const centerBias = 1 - (r * ringScale) * 0.14;
							const score = Math.min(minNormDist, 1.25) + centerBias * 0.25;
							if (minNormDist >= 1.0) {
								if (!foundCleanSlot || score > bestScore) {
									foundCleanSlot = true;
									bestScore = score;
									bestOx = ox;
									bestOy = oy;
								}
							} else if (!foundCleanSlot && score > bestScore) {
								bestScore = score;
								bestOx = ox;
								bestOy = oy;
							}
						}

						if (foundCleanSlot) break;
					}
				}

				occupied.push({ ox: bestOx, oy: bestOy });
				const tx = posMod(centerX + bestOx, worldW);
				const ty = posMod(centerY + bestOy, worldH);

				// Stage very distant cards just outside the viewport edge so glide speed stays calm
				const curDx = wrapDelta(d.x - centerX, worldW);
				const curDy = wrapDelta(d.y - centerY, worldH);
				const normEdge = Math.hypot(curDx / edgeRadiusX, curDy / edgeRadiusY);
				if (normEdge > 1.35) {
					const angle = Math.atan2(curDy, curDx);
					d.x = posMod(centerX + Math.cos(angle) * edgeRadiusX * 1.12, worldW);
					d.y = posMod(centerY + Math.sin(angle) * edgeRadiusY * 1.12, worldH);
					d.vx = 0;
					d.vy = 0;
					d.nullX = 0;
					d.nullY = 0;
					d.nullVx = 0;
					d.nullVy = 0;
				}

				d.blastVx = 0;
				d.blastVy = 0;
				tagRecallTargets.set(idx, { tx, ty });
			});

			camVx = 0;
			camVy = 0;
			lastTagFocusIdx = outOfView[0];
			return;
		}

		// All matching cards are already in view: clicking the same tag again cycles focus gently
		if (isSameTag && matching.length > 1) {
			const curPos = lastTagFocusIdx !== null ? matching.indexOf(lastTagFocusIdx) : -1;
			const bestIdx = matching[(curPos + 1) % matching.length];
			const target = driftStates[bestIdx];
			if (target) {
				lastTagFocusIdx = bestIdx;
				camVx = 0;
				camVy = 0;
				const hudOffsetY = (stageH * 0.04) / safeZoom;
				camFocusTarget = {
					x: camX + wrapDelta(target.x - camX, worldW),
					y: camY + wrapDelta(target.y - camY, worldH) - hudOffsetY,
					cardIndex: bestIdx,
				};
			}
		} else if (matching.length > 0) {
			lastTagFocusIdx = inView[0] ?? matching[0];
		}
	}

	function initStars(w: number, h: number) {
		const tileW = w * 1.6;
		const tileH = h * 1.6;
		const count = isMobile
			? Math.min(130, Math.max(80, Math.floor((tileW * tileH) / 11000)))
			: Math.min(440, Math.max(220, Math.floor((tileW * tileH) / 5600)));
		const starColors = [
			"#ffffff",
			"#fff4e8",
			"#ffd9bc",
			"#cbe8ff",
			"#c6f2e8",
		];
		const lightStarColors = [
			"#c26a2a",
			"#4a7599",
			"#2e8571",
			"#b58428",
			"#8a7a6c",
		];
		stars = Array.from({ length: count }, (_, i) => {
			const depth = 0.2 + Math.random() * 0.85;
			return {
				x: Math.random() * tileW,
				y: Math.random() * tileH,
				r: 0.55 + depth * 1.2,
				depth,
				alpha: 0.25 + Math.random() * 0.68,
				twinkleSpeed: 0.55 + Math.random() * 1.8,
				twinklePhase: Math.random() * Math.PI * 2,
				color: starColors[i % starColors.length],
				lightColor: lightStarColors[i % lightStarColors.length],
			};
		});
	}

	function bringCardToFront(index: number) {
		const d = driftStates[index];
		if (!d) return;
		if (d.zOrder < topZOrder) {
			topZOrder += 1;
			d.zOrder = topZOrder;
			driftStates = driftStates;
		}
	}

	function initDriftStates(w: number, h: number) {
		const rand = mulberry32(20260721 + friends.length * 131);

		// Dense, lively 2D toroidal cosmos (~13-15 cards visible at 100% zoom) while still roamable in all directions
		const targetArea = Math.max(w * h * 1.28, friends.length * 76000);
		const aspect = Math.max(1.35, w / Math.max(1, h));
		worldW = Math.max(w * 1.16, Math.sqrt(targetArea * aspect));
		worldH = Math.max(h * 1.16, targetArea / worldW);

		camX = worldW / 2;
		camY = worldH / 2;
		camTargetX = camX;
		camTargetY = camY;
		camVelX = 0;
		camVelY = 0;
		camRigAx = 0;
		camRigAy = 0;
		camVx = 0;
		camVy = 0;
		camZoom = 1;
		camZoomTarget = 1;
		zoomAnchorX = w / 2;
		zoomAnchorY = h / 2;
		camFocusTarget = null;

		const placed: Array<{ x: number; y: number }> = [];
		const baseSepX = 200;
		const baseSepY = 108;

		driftStates = friends.map((friend, i) => {
			let px = rand() * worldW;
			let py = rand() * worldH;

			for (let attempt = 0; attempt < 64; attempt++) {
				const relax = attempt > 32 ? 0.8 : 1;
				const candX = rand() * worldW;
				const candY = rand() * worldH;

				const relX = wrapDelta(candX - camX, worldW);
				const relY = wrapDelta(candY - camY, worldH);
				if (attempt < 12 && relX < -w * 0.2 && relY < -h * 0.3) {
					continue;
				}

				const tooClose = placed.some((p) => {
					const dx = Math.abs(wrapDelta(p.x - candX, worldW));
					const dy = Math.abs(wrapDelta(p.y - candY, worldH));
					return dx < baseSepX * relax && dy < baseSepY * relax;
				});

				px = candX;
				py = candY;
				if (!tooClose) break;
			}

			placed.push({ x: px, y: py });

			const depth = 0.8 + rand() * 0.26;
			const baseOpacity = 0.87 + ((depth - 0.8) / 0.26) * 0.13;
			const heading = rand() * Math.PI * 2;
			const speed = (10 + rand() * 14) * depth;
			const mass = clamp(1.36 - depth * 0.42 + (rand() - 0.5) * 0.16, 0.76, 1.28);
			const tilt = (rand() - 0.5) * 16;
			const tiltPhase = rand() * Math.PI * 2;
			const accentObj = getFriendAccent(friend, i);

			return {
				x: px,
				y: py,
				vx: Math.cos(heading) * speed,
				vy: Math.sin(heading) * speed,
				mass,
				nullX: 0,
				nullY: 0,
				nullVx: 0,
				nullVy: 0,
				tiltX: 0,
				tiltY: 0,
				heading,
				speed,
				wanderFreq: 0.16 + rand() * 0.24,
				wanderPhase: rand() * Math.PI * 2,
				tiltPhase,
				baseTilt: tilt,
				depth,
				baseOpacity,
				zOrder: Math.round(depth * 10),
				driftTime: 0,
				resumeRamp: 0,
				renderTilt: tilt + Math.sin(tiltPhase) * 2.1,
				blastVx: 0,
				blastVy: 0,
				blastSpin: 0,
				blastScaleRatio: 1,
				accent: accentObj.main,
				accentSoft: accentObj.soft,
			};
		});
		topZOrder = 15;
	}

	// =========================================================================
	// Authentic Vanilla Minecraft 16-Frame Explosion (32x32) & 8-Frame Poof/Smoke (8x8) Sprites
	// Incremental chunked builder avoids blocking the main thread on mobile click!
	// =========================================================================
	function ensurePuffSprites() {
		if (typeof document === "undefined" || poofFrames.length > 0) return;

		// Build 8-frame 8x8 vanilla generic_7..0 pixel puff sprites (poof = white/light-gray, smoke = dark-gray)
		const puffMasks: string[][] = [
			[
				"..####..",
				".######.",
				"########",
				"########",
				"########",
				"########",
				".######.",
				"..####..",
			],
			[
				"..####..",
				".######.",
				"########",
				"#######.",
				"########",
				".######.",
				"..####..",
				"........",
			],
			[
				"...##...",
				".######.",
				".######.",
				"#######.",
				".######.",
				"..####..",
				"........",
				"........",
			],
			[
				"........",
				"..####..",
				".#####..",
				".######.",
				"..####..",
				"...##...",
				"........",
				"........",
			],
			[
				"........",
				"..###...",
				".#####..",
				".####...",
				"..###...",
				"........",
				"........",
				"........",
			],
			[
				"........",
				"........",
				"..###...",
				"..####..",
				"..###...",
				"........",
				"........",
				"........",
			],
			[
				"........",
				"........",
				"...##...",
				"..###...",
				"...#....",
				"........",
				"........",
				"........",
			],
			[
				"........",
				"........",
				"........",
				"...##...",
				"...#....",
				"........",
				"........",
				"........",
			],
		];

		function makePuffSet(palette: [string, string, string, string]) {
			const rand = mulberry32(palette[0].charCodeAt(1) * 997);
			return puffMasks.map((mask) => {
				const c = document.createElement("canvas");
				c.width = 8;
				c.height = 8;
				const ctx = c.getContext("2d");
				if (!ctx) return c;
				for (let y = 0; y < 8; y++) {
					for (let x = 0; x < 8; x++) {
						if (mask[y][x] !== "#") continue;
						const shade = (x + y) / 14 + (rand() - 0.5) * 0.28;
						const col =
							shade < 0.35
								? palette[0]
								: shade < 0.62
									? palette[1]
									: shade < 0.85
										? palette[2]
										: palette[3];
						ctx.fillStyle = col;
						ctx.fillRect(x, y, 1, 1);
					}
				}
				return c;
			});
		}

		poofFrames = makePuffSet(["#ffffff", "#efefef", "#d4d4d4", "#b4b4b4"]);
		smokeFrames = makePuffSet(["#9a9a9a", "#7c7c7c", "#5e5e5e", "#424242"]);
	}

	function initExplosionVariantSeed(v: number) {
		const rand = mulberry32(90421 + v * 7919);
		spriteBuildLobesCache = Array.from({ length: 10 }, (_, idx) => {
			const ang = (idx / 10) * Math.PI * 2 + (rand() - 0.5) * 0.55;
			const dist = idx < 3 ? rand() * 0.24 : 0.28 + rand() * 0.34;
			return {
				x: Math.cos(ang) * dist,
				y: Math.sin(ang) * dist,
				r: 0.34 + rand() * 0.24,
				phase: rand() * Math.PI * 2,
			};
		});
		const dither = new Float32Array(32 * 32);
		const erodeNoise = new Float32Array(32 * 32);
		for (let i = 0; i < 32 * 32; i++) {
			dither[i] = rand();
			erodeNoise[i] = rand();
		}
		const smoothErode = new Float32Array(32 * 32);
		for (let y = 0; y < 32; y++) {
			for (let x = 0; x < 32; x++) {
				const x1 = Math.min(31, x + 1);
				const y1 = Math.min(31, y + 1);
				smoothErode[y * 32 + x] =
					(erodeNoise[y * 32 + x] +
						erodeNoise[y * 32 + x1] +
						erodeNoise[y1 * 32 + x] +
						erodeNoise[y1 * 32 + x1]) *
					0.25;
			}
		}
		spriteBuildDitherCache = dither;
		spriteBuildSmoothErodeCache = smoothErode;
	}

	function buildMinecraftSpriteChunk(maxFrames: number): boolean {
		if (typeof document === "undefined" || spriteBuildDone) return true;
		ensurePuffSprites();

		// Mobile only needs 1 seeded variant (16 frames, varied via flipX/flipY); desktop builds 3
		const targetVariants = isMobile ? 1 : 3;
		let built = 0;

		while (spriteBuildNextVariant < targetVariants && built < maxFrames) {
			if (spriteBuildNextFrame === 0) {
				initExplosionVariantSeed(spriteBuildNextVariant);
				if (!explosionFrames[spriteBuildNextVariant]) {
					explosionFrames[spriteBuildNextVariant] = [];
				}
			}
			const lobes = spriteBuildLobesCache!;
			const dither = spriteBuildDitherCache!;
			const smoothErode = spriteBuildSmoothErodeCache!;
			const f = spriteBuildNextFrame;

			const canvas = document.createElement("canvas");
			canvas.width = 32;
			canvas.height = 32;
			const ctx = canvas.getContext("2d");
			if (ctx) {
				const img = ctx.createImageData(32, 32);
				const data = img.data;
				const t = f / 15;
				const cloudScale =
					f === 0
						? 0.48
						: f === 1
							? 0.74
							: f <= 5
								? 0.86 + (f - 2) * 0.045
								: 1.0 + (f - 5) * 0.015;
				const erodeCutoff =
					f < 4 ? -0.3 : f < 10 ? (f - 3) * 0.105 : 0.63 + (f - 9) * 0.058;
				const baseLum =
					f === 0
						? 255
						: f <= 2
							? 248 - f * 6
							: f <= 6
								? 234 - (f - 2) * 14
								: Math.max(76, 178 - (f - 6) * 11.5);
				const spread = 1 + t * 0.28;

				for (let py = 0; py < 32; py++) {
					for (let px = 0; px < 32; px++) {
						const nx = (px - 15.5) / (14.5 * cloudScale);
						const ny = (py - 15.5) / (14.5 * cloudScale);
						const distC = Math.hypot(nx, ny);
						if (distC > 1.15) continue;

						let field = 0;
						for (let l = 0; l < lobes.length; l++) {
							const lb = lobes[l];
							const dx = nx - lb.x * spread;
							const dy = ny - lb.y * spread;
							const d2 = dx * dx + dy * dy;
							const r2 = lb.r * lb.r;
							if (d2 < r2 * 2.1) {
								field += Math.max(0, 1 - d2 / (r2 * 1.45));
							}
						}

						const idx = py * 32 + px;
						const pixNoise = dither[idx];
						const chunkNoise = smoothErode[idx];
						const centerHollow =
							f >= 5
								? Math.max(0, 1 - distC / (0.45 + (f - 5) * 0.065)) *
									(0.28 + (f - 5) * 0.075)
								: 0;
						const density = field * 0.72 + (chunkNoise - 0.5) * 0.34 - centerHollow;
						if (density < 0.34 + erodeCutoff) continue;

						const shadeDir = (-nx * 0.55 - ny * 0.65) * 28;
						const depthBoost = clamp((density - (0.34 + erodeCutoff)) * 42, -16, 26);
						const grain = (pixNoise - 0.5) * 26;
						const rawLum = clamp(baseLum + shadeDir + depthBoost + grain, 48, 255);
						const qLum = Math.round(rawLum / 16) * 16;

						const rCol = clamp(qLum + (f <= 1 ? 4 : 0), 0, 255);
						const gCol = clamp(qLum + (f === 0 ? 2 : 0), 0, 255);
						const bCol = clamp(qLum - (f <= 1 ? 3 : 0), 0, 255);

						const o = idx * 4;
						data[o] = rCol;
						data[o + 1] = gCol;
						data[o + 2] = bCol;
						data[o + 3] = 255;
					}
				}
				ctx.putImageData(img, 0, 0);
			}
			explosionFrames[spriteBuildNextVariant].push(canvas);
			spriteBuildNextFrame++;
			built++;

			if (spriteBuildNextFrame >= 16) {
				spriteBuildNextFrame = 0;
				spriteBuildNextVariant++;
			}
		}

		if (spriteBuildNextVariant >= targetVariants) {
			spriteBuildDone = true;
			spriteBuildLobesCache = null;
			spriteBuildDitherCache = null;
			spriteBuildSmoothErodeCache = null;
			return true;
		}
		return false;
	}

	function scheduleSpritePrebuild() {
		if (spriteBuildDone || spriteBuildIdleId !== null || typeof window === "undefined") return;
		const runChunk = () => {
			spriteBuildIdleId = null;
			const done = buildMinecraftSpriteChunk(isMobile ? 2 : 4);
			if (!done) {
				scheduleSpritePrebuild();
			}
		};
		if ("requestIdleCallback" in window) {
			spriteBuildIdleId = (
				window as unknown as {
					requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
				}
			).requestIdleCallback(runChunk, { timeout: 220 });
		} else {
			spriteBuildIdleId = window.setTimeout(runChunk, 40);
		}
	}

	function cancelSpritePrebuild() {
		if (spriteBuildIdleId === null || typeof window === "undefined") return;
		if ("cancelIdleCallback" in window) {
			(
				window as unknown as { cancelIdleCallback: (id: number) => void }
			).cancelIdleCallback(spriteBuildIdleId);
		} else {
			clearTimeout(spriteBuildIdleId);
		}
		spriteBuildIdleId = null;
	}

	function buildMinecraftSprites() {
		if (typeof document === "undefined" || spriteBuildDone) return;
		buildMinecraftSpriteChunk(64);
	}

	function spawnLaunchPuff(x: number, y: number) {
		// Mini vanilla TNT-cannon muzzle puff at bottom-center when TNT launches out
		const count = isMobile ? 8 : 14;
		for (let i = 0; i < count; i++) {
			const ang = -Math.PI * (0.15 + Math.random() * 0.7);
			const spd = 90 + Math.random() * 240;
			mcParticles.push({
				kind: i % 3 === 0 ? "smoke" : "poof",
				x: x + (Math.random() - 0.5) * 44,
				y: y + (Math.random() - 0.5) * 16,
				vx: Math.cos(ang) * spd,
				vy: Math.sin(ang) * spd,
				size: 30 + Math.random() * 28,
				variant: 0,
				flipX: Math.random() < 0.5,
				flipY: Math.random() < 0.5,
				delay: 0,
				life: 0,
				maxLife: 0.34 + Math.random() * 0.24,
				drag: 3.4,
				gravity: -28,
			});
		}
	}

	function spawnFuseSmoke() {
		// Vanilla Minecraft primed TNT emits crisp 8x8 gray pixel smoke puffs rising from the top fuse
		const cx = fxW / 2 + tntPosX + tntJitterX;
		const cy = fxH / 2 + tntPosY - 54 * tntScale + tntJitterY;
		mcParticles.push({
			kind: Math.random() < 0.72 ? "smoke" : "poof",
			x: cx + (Math.random() - 0.5) * 14,
			y: cy + (Math.random() - 0.5) * 8,
			vx: (Math.random() - 0.5) * 34,
			vy: -(52 + Math.random() * 58),
			size: 20 + Math.random() * 14,
			variant: 0,
			flipX: Math.random() < 0.5,
			flipY: Math.random() < 0.5,
			delay: 0,
			life: 0,
			maxLife: 0.38 + Math.random() * 0.24,
			drag: 2.2,
			gravity: -22,
		});
	}

	function spawnMinecraftExplosion(cx: number, cy: number) {
		buildMinecraftSprites();
		const variantCount = Math.max(1, explosionFrames.length);
		const maxDist = Math.hypot(fxW / 2, fxH / 2) || 1;

		// Layer 1: Viewport-bounded overlapping vanilla 16-frame pixel explosion_0..15 sprites
		// Uses viewport dimensions (fxW x fxH) so tall mobile grid pages never spawn 100+ offscreen clouds!
		const stepX = isMobile
			? Math.max(150, fxW / 3.2)
			: Math.max(130, Math.min(200, fxW / 8));
		const stepY = isMobile
			? Math.max(160, fxH / 4.2)
			: Math.max(120, Math.min(180, fxH / 5.5));
		const cols = Math.max(1, Math.ceil(fxW / stepX));
		const rows = Math.max(1, Math.ceil(fxH / stepY));

		for (let r = 0; r <= rows; r++) {
			for (let c = 0; c <= cols; c++) {
				const px = (c / cols) * fxW + (Math.random() - 0.5) * stepX * 0.65;
				const py = (r / rows) * fxH + (Math.random() - 0.5) * stepY * 0.65;
				const dist = Math.hypot(px - cx, py - cy);
				const waveDelay = (dist / maxDist) * 0.13 + Math.random() * 0.04;
				const spriteSize = Math.max(stepX, stepY) * (1.45 + Math.random() * 0.65);

				mcParticles.push({
					kind: "explosion",
					x: px,
					y: py,
					vx: ((px - cx) / Math.max(40, dist)) * (25 + Math.random() * 45),
					vy: ((py - cy) / Math.max(40, dist)) * (25 + Math.random() * 45) - 12,
					size: spriteSize,
					variant: Math.floor(Math.random() * variantCount),
					flipX: Math.random() < 0.5,
					flipY: Math.random() < 0.5,
					delay: waveDelay,
					life: 0,
					maxLife: 0.62 + Math.random() * 0.26,
					drag: 3.0,
					gravity: -10,
				});
			}
		}

		// Layer 2: Dense epicenter vanilla explosion cluster (immediate t=0 punch!)
		const epicenterCount = isMobile ? 7 : 16;
		for (let i = 0; i < epicenterCount; i++) {
			const ang = (i / epicenterCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
			const rad = i < 3 ? Math.random() * 40 : 65 + Math.random() * (isMobile ? 120 : 190);
			mcParticles.push({
				kind: "explosion",
				x: cx + Math.cos(ang) * rad,
				y: cy + Math.sin(ang) * rad,
				vx: Math.cos(ang) * (50 + Math.random() * 90),
				vy: Math.sin(ang) * (50 + Math.random() * 90),
				size: (isMobile ? 170 : 210) + Math.random() * (isMobile ? 90 : 130),
				variant: Math.floor(Math.random() * variantCount),
				flipX: Math.random() < 0.5,
				flipY: Math.random() < 0.5,
				delay: i < 3 ? 0 : Math.random() * 0.06,
				life: 0,
				maxLife: 0.58 + Math.random() * 0.24,
				drag: 3.2,
				gravity: -8,
			});
		}

		// Layer 3: Vanilla Minecraft radial white `poof` (generic_7..0) & trailing dark `smoke` puffs
		const puffCount = isMobile ? 22 : 64;
		for (let i = 0; i < puffCount; i++) {
			const ang = (i / puffCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
			const spd = 220 + Math.random() * (isMobile ? 540 : 760);
			const isDarkSmoke = i % 4 === 0;
			mcParticles.push({
				kind: isDarkSmoke ? "smoke" : "poof",
				x: cx + Math.cos(ang) * (12 + Math.random() * 40),
				y: cy + Math.sin(ang) * (12 + Math.random() * 40),
				vx: Math.cos(ang) * spd,
				vy: Math.sin(ang) * spd,
				size: isDarkSmoke ? 26 + Math.random() * 24 : 36 + Math.random() * 44,
				variant: 0,
				flipX: Math.random() < 0.5,
				flipY: Math.random() < 0.5,
				delay: Math.random() * 0.05,
				life: 0,
				maxLife: 0.56 + Math.random() * 0.44,
				drag: 2.7 + Math.random() * 1.1,
				gravity: isDarkSmoke ? -36 : -14,
			});
		}
	}

	function drawBlastFx(ctx: CanvasRenderingContext2D, dt: number) {
		ctx.clearRect(0, 0, fxW, fxH);
		// Crisp nearest-neighbor scaling so every explosion sprite looks 100% authentic Minecraft pixel art!
		ctx.imageSmoothingEnabled = false;

		for (let i = mcParticles.length - 1; i >= 0; i--) {
			const p = mcParticles[i];
			if (p.delay > 0) {
				p.delay -= dt;
				continue;
			}
			p.life += dt;
			const prog = p.life / p.maxLife;
			if (prog >= 1) {
				mcParticles.splice(i, 1);
				continue;
			}
			const damp = Math.exp(-dt * p.drag);
			p.vx *= damp;
			p.vy = p.vy * damp + p.gravity * dt;
			p.x += p.vx * dt;
			p.y += p.vy * dt;

			let sprite: HTMLCanvasElement | undefined;
			if (p.kind === "explosion") {
				const set = explosionFrames[p.variant] || explosionFrames[0];
				if (set) {
					const frameIdx = Math.min(15, Math.floor(prog * 16));
					sprite = set[frameIdx];
				}
			} else if (p.kind === "poof") {
				const frameIdx = Math.min(7, Math.floor(prog * 8));
				sprite = poofFrames[frameIdx];
			} else {
				const frameIdx = Math.min(7, Math.floor(prog * 8));
				sprite = smokeFrames[frameIdx];
			}

			if (!sprite) continue;
			const s = Math.round(p.size);
			const dx = Math.round(p.x);
			const dy = Math.round(p.y);

			if (p.flipX || p.flipY) {
				ctx.save();
				ctx.translate(dx, dy);
				ctx.scale(p.flipX ? -1 : 1, p.flipY ? -1 : 1);
				ctx.drawImage(sprite, -Math.round(s / 2), -Math.round(s / 2), s, s);
				ctx.restore();
			} else {
				ctx.drawImage(sprite, dx - Math.round(s / 2), dy - Math.round(s / 2), s, s);
			}
		}
		fxHasContent = true;
	}

	function cancelGatherAnims() {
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

	async function transitionCosmosToGrid() {
		if (!stageEl || driftStates.length === 0 || prefersReducedMotion) {
			viewMode = "grid";
			return;
		}

		cancelGatherAnims();
		hoveredIndex = null;
		camVx = 0;
		camVy = 0;
		camFocusTarget = null;
		camZoomTarget = camZoom;

		const stageRect = stageEl.getBoundingClientRect();
		const snaps = new Map<
			number,
			{ cx: number; cy: number; w: number; rotZ: number; opacity: number }
		>();

		for (let i = 0; i < friends.length; i++) {
			const d = driftStates[i];
			if (!d) continue;
			const { sx, sy } = getCardScreenPos(d);
			const renderedW =
				DRIFT_CARD_W * DRIFT_BASE_SCALE * d.depth * camZoom * d.blastScaleRatio;
			const onOrNearScreen =
				sx >= -240 && sx <= stageW + 240 && sy >= -200 && sy <= stageH + 200;

			if (onOrNearScreen) {
				snaps.set(i, {
					cx: sx,
					cy: sy,
					w: renderedW,
					rotZ: d.renderTilt,
					opacity: clamp(d.baseOpacity, 0.72, 1),
				});
			} else {
				// Off-screen cards sweep cleanly in from all four edges of the viewport
				const ang = Math.atan2(sy - stageH / 2, sx - stageW / 2);
				const edgeX = stageW / 2 + Math.cos(ang) * (stageW * 0.62 + 190);
				const edgeY = stageH / 2 + Math.sin(ang) * (stageH * 0.62 + 160);
				snaps.set(i, {
					cx: edgeX,
					cy: edgeY,
					w: renderedW * 0.9,
					rotZ: d.renderTilt * 1.4,
					opacity: 0.45,
				});
			}
		}

		isGathering = true;
		viewMode = "grid";
		// Lazily preload real Minecraft TNT audio & chunked pixel sprites while user browses overview
		preloadMcTntAudio();
		scheduleSpritePrebuild();
		await svelteTick();

		if (!stageEl) {
			isGathering = false;
			return;
		}

		const gridEls = Array.from(
			stageEl.querySelectorAll<HTMLElement>("[data-grid-card]"),
		);
		const anims: Animation[] = [];
		const vh = typeof window !== "undefined" ? window.innerHeight : stageH;

		gridEls.forEach((el, order) => {
			const idx = Number(el.dataset.gridCard);
			const snap = snaps.get(idx);
			if (!snap) return;

			const r = el.getBoundingClientRect();
			// On mobile/tall grids, skip creating WAAPI animations for cards far below the fold
			if (isMobile && (r.top > vh + 180 || r.bottom < -180)) {
				return;
			}
			const targetCx = r.left - stageRect.left + r.width / 2;
			const targetCy = r.top - stageRect.top + r.height / 2;
			const dx = snap.cx - targetCx;
			const dy = snap.cy - targetCy;
			const startScale = clamp(snap.w / Math.max(1, r.width), 0.35, 1.65);
			const dist = Math.hypot(dx, dy);
			const duration = Math.round(clamp(500 + dist * 0.16, 520, 700));
			const delay = Math.min(110, order * 9);

			const anim = el.animate(
				[
					{
						transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${startScale.toFixed(4)}) rotate(${snap.rotZ.toFixed(2)}deg)`,
						opacity: snap.opacity,
					},
					{
						transform: "translate3d(0, 0, 0) scale(1) rotate(0deg)",
						opacity: 1,
					},
				],
				{
					duration,
					delay,
					easing: "cubic-bezier(0.16, 1, 0.3, 1)",
					fill: "backwards",
				},
			);
			anims.push(anim);
		});

		gatherAnims = anims;
		await Promise.allSettled(anims.map((a) => a.finished));
		if (gatherAnims === anims) {
			gatherAnims = [];
			isGathering = false;
		}
	}

	// =========================================================================
	// Real Vanilla Minecraft TNT Audio Player (mc-fuse.mp3 + mc-explode1..4.mp3)
	// Lazily preloaded upon entering overview -> zero initial page load overhead
	// =========================================================================
	function getTntAudioContext(): AudioContext | null {
		if (typeof window === "undefined") return null;
		try {
			if (!tntAudioCtx) {
				const Ctx =
					window.AudioContext ||
					(window as unknown as { webkitAudioContext?: typeof AudioContext })
						.webkitAudioContext;
				if (!Ctx) return null;
				tntAudioCtx = new Ctx();
			}
			if (tntAudioCtx.state === "suspended") {
				void tntAudioCtx.resume();
			}
			return tntAudioCtx;
		} catch {
			return null;
		}
	}

	function preloadMcTntAudio() {
		if (mcAudioPreloadStarted || typeof window === "undefined") return;
		mcAudioPreloadStarted = true;
		const ctx = getTntAudioContext();
		if (!ctx) return;

		const loadBuf = async (url: string): Promise<AudioBuffer | null> => {
			try {
				const res = await fetch(url);
				if (!res.ok) return null;
				const arr = await res.arrayBuffer();
				return await ctx.decodeAudioData(arr);
			} catch {
				return null;
			}
		};

		void loadBuf(MC_FUSE_URL).then((buf) => {
			if (buf) mcFuseBuffer = buf;
		});
		MC_EXPLODE_URLS.forEach((url, idx) => {
			void loadBuf(url).then((buf) => {
				if (buf) mcExplodeBuffers[idx] = buf;
			});
		});
	}

	function stopActiveFuseAudio() {
		if (activeFuseSource) {
			try {
				activeFuseSource.stop();
			} catch {
				// ignore
			}
			activeFuseSource = null;
		}
		if (activeFuseEl) {
			try {
				activeFuseEl.pause();
				activeFuseEl.currentTime = 0;
			} catch {
				// ignore
			}
			activeFuseEl = null;
		}
	}

	function playTntLaunchAndFuse(durationSec: number) {
		stopActiveFuseAudio();
		preloadMcTntAudio();
		const ctx = getTntAudioContext();

		if (ctx && mcFuseBuffer) {
			const now = ctx.currentTime;
			const src = ctx.createBufferSource();
			src.buffer = mcFuseBuffer;
			const gain = ctx.createGain();
			gain.gain.setValueAtTime(0.58, now);
			gain.gain.setValueAtTime(0.58, now + Math.max(0.05, durationSec - 0.06));
			gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
			src.connect(gain).connect(ctx.destination);
			src.start(now);
			src.stop(now + durationSec + 0.02);
			activeFuseSource = src;
			return;
		}

		// Instant fallback if clicked before AudioBuffer decode finishes
		try {
			const audio = new Audio(MC_FUSE_URL);
			audio.volume = 0.58;
			activeFuseEl = audio;
			void audio.play();
		} catch {
			// ignore
		}
	}

	function playTntExplosion() {
		stopActiveFuseAudio();
		const ctx = getTntAudioContext();
		const idx = Math.floor(Math.random() * MC_EXPLODE_URLS.length);
		const buf = mcExplodeBuffers[idx] ?? mcExplodeBuffers.find((b) => b !== null) ?? null;

		if (ctx && buf) {
			const now = ctx.currentTime;
			const src = ctx.createBufferSource();
			src.buffer = buf;
			// Vanilla Minecraft slight explosion pitch randomization
			src.playbackRate.value = 0.86 + Math.random() * 0.2;
			const gain = ctx.createGain();
			// explode1..4 peak near 0 dBFS (~20 dB hotter than fuse), so ~0.36 linear (-9 dB) lands at ~55-60% perceived headphone-safe loudness
			gain.gain.setValueAtTime(0.36, now);
			src.connect(gain).connect(ctx.destination);
			src.start(now);
			return;
		}

		try {
			const audio = new Audio(MC_EXPLODE_URLS[idx]);
			audio.volume = 0.36;
			void audio.play();
		} catch {
			// ignore
		}
	}

	function startTntGridToCosmos() {
		if (prefersReducedMotion) {
			viewMode = "cosmos";
			return;
		}
		syncFxCanvasSize();
		ensurePuffSprites();
		scheduleSpritePrebuild();
		cancelGatherAnims();
		hoveredIndex = null;
		tntPhase = "priming";
		tntElapsed = 0;
		tntFlashWhite = true;
		tntScale = 1.52;
		tntPosX = 0;
		tntPosY = fxH * 0.52 + 76;
		tntRotX = -38;
		tntRotY = 22;
		tntRotZ = -8;
		tntJitterX = 0;
		tntJitterY = 0;
		tntShadowOpacity = 0;
		tntShadowScale = 0.5;
		tntSparkAccum = 0;
		// Muzzle blast puff right at bottom-center of viewport like a Minecraft TNT cannon launch!
		spawnLaunchPuff(fxW / 2, fxH - 18);
		playTntLaunchAndFuse(TNT_PRIME_DURATION);
		resumeLoop();
	}

	function detonateTntIntoCosmos() {
		syncFxCanvasSize();
		const gridRects = new Map<number, { cx: number; cy: number; w: number }>();

		if (stageEl) {
			const els = stageEl.querySelectorAll<HTMLElement>("[data-grid-card]");
			els.forEach((el) => {
				const r = el.getBoundingClientRect();
				// Only anchor cards currently visible (or just outside) the viewport; off-screen cards scatter radially
				if (r.bottom < -160 || r.top > fxH + 160) return;
				const idx = Number(el.dataset.gridCard);
				gridRects.set(idx, {
					cx: r.left + r.width / 2,
					cy: r.top + r.height / 2,
					w: r.width,
				});
			});
		}

		// Reset page scroll cleanly before collapsing tall mobile grid back to 100dvh cosmos
		if (typeof window !== "undefined" && window.scrollY > 0) {
			window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
		}

		// Reset camera cleanly & switch straight to cosmos at the exact explosion frame
		camX = worldW / 2;
		camY = worldH / 2;
		camTargetX = camX;
		camTargetY = camY;
		camVelX = 0;
		camVelY = 0;
		camRigAx = 0;
		camRigAy = 0;
		camVx = 0;
		camVy = 0;
		camZoom = 1;
		camZoomTarget = 1;
		camFocusTarget = null;
		tagRecallTargets.clear();
		paused = false;
		viewMode = "cosmos";

		const epiX = fxW / 2;
		const epiY = fxH / 2;

		for (let i = 0; i < driftStates.length; i++) {
			const d = driftStates[i];
			const g = gridRects.get(i);
			d.nullX = 0;
			d.nullY = 0;
			d.nullVx = 0;
			d.nullVy = 0;
			d.tiltX = 0;
			d.tiltY = 0;
			if (g) {
				d.x = posMod(camX + (g.cx - epiX), worldW);
				d.y = posMod(camY + (g.cy - epiY), worldH);
				const rx = g.cx - epiX;
				const ry = g.cy - epiY;
				const dist = Math.hypot(rx, ry);
				const baseAngle =
					dist < 36 ? i * 2.39996 + 0.4 : Math.atan2(ry, rx);
				const angle = baseAngle + (Math.random() - 0.5) * 0.42;
				// Closer & lighter cards receive stronger TNT impulse (F = ma)
				const proxBoost = clamp(1 - dist / Math.max(360, fxW * 0.55), 0.15, 1);
				const blastSpeed = (380 + proxBoost * 460 + Math.random() * 140) / d.mass;

				d.vx = Math.cos(angle) * blastSpeed;
				d.vy = Math.sin(angle) * blastSpeed;
				d.blastVx = d.vx;
				d.blastVy = d.vy;
				d.blastSpin = (Math.random() < 0.5 ? -1 : 1) * (55 + Math.random() * 75);
				d.blastScaleRatio = clamp(
					g.w / Math.max(1, DRIFT_CARD_W * DRIFT_BASE_SCALE * d.depth),
					0.65,
					1.6,
				);
				d.heading = angle;
				d.renderTilt = 0;
				d.resumeRamp = 1;
			} else {
				// Off-screen / filtered cards launch outward from a tight ring around center
				const ang = i * 2.39996;
				const ringR = 110 + (i % 5) * 38;
				d.x = posMod(camX + Math.cos(ang) * ringR, worldW);
				d.y = posMod(camY + Math.sin(ang) * ringR, worldH);
				const blastSpeed = (280 + (i % 4) * 70) / d.mass;
				d.vx = Math.cos(ang) * blastSpeed;
				d.vy = Math.sin(ang) * blastSpeed;
				d.blastVx = d.vx;
				d.blastVy = d.vy;
				d.blastSpin = (Math.random() - 0.5) * 60;
				d.blastScaleRatio = 1;
				d.heading = ang;
				d.renderTilt = 0;
				d.resumeRamp = 1;
			}
		}

		void svelteTick().then(() => {
			applyDriftCardTransforms();
		});

		// Trigger vanilla Minecraft 16-frame pixel explosion, crisp flash, sound & damped camera shake
		spawnMinecraftExplosion(epiX, epiY);
		playTntExplosion();
		blastFlashAlpha = 0.58;
		blastShakeActive = true;
		blastShakeElapsed = 0;
		tntPhase = "exploding";
		tntElapsed = 0;
	}

	function toggleViewMode() {
		settleEntranceNow();
		if (tntPhase === "priming" || isGathering) return;
		if (pickedIndex !== null) {
			pickedIndex = null;
			pickupPhase = "idle";
			backdropAlpha = 0;
			cardOpacity = 1;
			velX = 0;
			velY = 0;
		}
		if (viewMode === "cosmos") {
			void transitionCosmosToGrid();
		} else {
			startTntGridToCosmos();
		}
	}

	function applyDriftCardTransforms() {
		if (viewMode !== "cosmos" || driftStates.length === 0) return;
		const halfW = driftBoxW / 2;
		const halfH = driftBoxH / 2;
		const cullPadX = halfW * 1.45 + 48;
		const cullPadY = halfH * 1.45 + 48;

		for (let i = 0; i < driftStates.length; i++) {
			const el = driftCardEls[i];
			if (!el) continue;
			const d = driftStates[i];
			const dx = wrapDelta(d.x - camX, worldW);
			const dy = wrapDelta(d.y - camY, worldH);
			// Apply per-card decoupled X / Y inertial null-object lag offset
			const sx = stageW / 2 + (dx + d.nullX) * camZoom;
			const sy = stageH / 2 + (dy + d.nullY) * camZoom;

			// Off-screen culling: hide cards completely outside viewport to skip GPU layer compositing
			const offscreen =
				sx < -cullPadX ||
				sx > stageW + cullPadX ||
				sy < -cullPadY ||
				sy > stageH + cullPadY;
			if (offscreen || pickedIndex === i) {
				if (el.style.visibility !== "hidden") {
					el.style.visibility = "hidden";
				}
				// Ensure a newly mounted picked card still receives its real transform once so releaseCard() targets the true slot
				if (pickedIndex === i && !offscreen && !el.style.transform) {
					const scale = (DRIFT_BASE_SCALE * d.depth * camZoom * d.blastScaleRatio) / cardLod;
					el.style.transform = `translate3d(${(sx - halfW).toFixed(1)}px, ${(sy - halfH).toFixed(1)}px, 0) scale(${scale.toFixed(4)}) rotate(${d.renderTilt.toFixed(2)}deg)`;
				}
				continue;
			}

			const marginX = Math.max(0, worldW / 2 - Math.abs(dx));
			const marginY = Math.max(0, worldH / 2 - Math.abs(dy));
			const seamFade = Math.min(1, marginX / 48, marginY / 48);
			const matched = matchesTag(friends[i]);
			const cardBaseOp = matched ? (hoveredIndex === i ? 1 : d.baseOpacity) : 0.1;
			const scale = (DRIFT_BASE_SCALE * d.depth * camZoom * d.blastScaleRatio) / cardLod;

			if (el.style.visibility !== "visible") {
				el.style.visibility = "visible";
			}
			const has3dTilt =
				!isMobile && (Math.abs(d.tiltX) > 0.08 || Math.abs(d.tiltY) > 0.08);
			el.style.transform = has3dTilt
				? `translate3d(${(sx - halfW).toFixed(1)}px, ${(sy - halfH).toFixed(1)}px, 0) perspective(920px) rotateX(${d.tiltX.toFixed(2)}deg) rotateY(${d.tiltY.toFixed(2)}deg) scale(${scale.toFixed(4)}) rotate(${d.renderTilt.toFixed(2)}deg)`
				: `translate3d(${(sx - halfW).toFixed(1)}px, ${(sy - halfH).toFixed(1)}px, 0) scale(${scale.toFixed(4)}) rotate(${d.renderTilt.toFixed(2)}deg)`;
			el.style.opacity = (cardBaseOp * seamFade).toFixed(3);
			el.style.pointerEvents = !matched || seamFade < 0.08 ? "none" : "";
		}
	}

	function drawStarfield(ctx: CanvasRenderingContext2D, nowSec: number, dt: number) {
		ctx.clearRect(0, 0, stageW, stageH);
		const halfW = stageW / 2;
		const halfH = stageH / 2;
		const tileW = stageW * 1.6;
		const tileH = stageH * 1.6;

		for (let i = 0; i < stars.length; i++) {
			const s = stars[i];
			// Wrap on oversized 1.6x tile BEFORE scaling -> wrap seam stays strictly off-screen at all zoom levels (55%-215%)!
			const zoomFactor = 1 + (camZoom - 1) * 0.24 * s.depth;
			const dx = wrapDelta(s.x - camX * s.depth * 0.36, tileW);
			const dy = wrapDelta(s.y - camY * s.depth * 0.36, tileH);
			const px = halfW + dx * zoomFactor - pointerNormX * 12 * s.depth;
			const py = halfH + dy * zoomFactor - pointerNormY * 10 * s.depth;
			if (px < -12 || px > stageW + 12 || py < -12 || py > stageH + 12) continue;
			const tw = prefersReducedMotion
				? 1
				: 0.55 + 0.45 * Math.sin(nowSec * s.twinkleSpeed + s.twinklePhase);
			const sr = s.r * (0.85 + camZoom * 0.15);

			const starAlphaScale = isDarkTheme ? 1 : 0.62;
			ctx.globalAlpha = Math.min(1, s.alpha * tw * starAlphaScale);
			ctx.fillStyle = isDarkTheme ? s.color : s.lightColor;
			// Fast fillRect for sub-1.35px stars avoids expensive per-star path tessellation on mobile GPUs
			if (sr < 1.35 || isMobile) {
				const d = sr * 1.85;
				ctx.fillRect(px - sr, py - sr, d, d);
			} else {
				ctx.beginPath();
				ctx.arc(px, py, sr, 0, Math.PI * 2);
				ctx.fill();
			}

			if (!isMobile && sr > 1.45 && tw > 0.82) {
				ctx.globalAlpha = (isDarkTheme ? 0.25 : 0.22) * tw;
				ctx.fillRect(px - sr * 2.4, py - 0.35, sr * 4.8, 0.7);
				ctx.fillRect(px - 0.35, py - sr * 2.4, 0.7, sr * 4.8);
			}
		}

		if (
			!prefersReducedMotion &&
			!paused &&
			shootingStars.length < 2 &&
			Math.random() < dt * 0.28
		) {
			const fromLeft = Math.random() > 0.3;
			shootingStars.push({
				x: fromLeft
					? Math.random() * stageW * 0.6
					: stageW * (0.4 + Math.random() * 0.6),
				y: Math.random() * stageH * 0.38,
				vx: (fromLeft ? 1 : -1) * (460 + Math.random() * 260),
				vy: 160 + Math.random() * 140,
				len: 85 + Math.random() * 75,
				life: 0,
				maxLife: 0.75 + Math.random() * 0.45,
			});
		}

		for (let i = shootingStars.length - 1; i >= 0; i--) {
			const m = shootingStars[i];
			m.life += dt;
			m.x += m.vx * dt;
			m.y += m.vy * dt;

			const progress = m.life / m.maxLife;
			if (progress >= 1) {
				shootingStars.splice(i, 1);
				continue;
			}

			const fade = Math.sin(progress * Math.PI);
			const speedMag = Math.hypot(m.vx, m.vy) || 1;
			const tx = m.x - (m.vx / speedMag) * m.len;
			const ty = m.y - (m.vy / speedMag) * m.len;

			const grad = ctx.createLinearGradient(m.x, m.y, tx, ty);
			if (isDarkTheme) {
				grad.addColorStop(0, `rgba(255, 244, 232, ${0.85 * fade})`);
				grad.addColorStop(0.35, `rgba(238, 124, 55, ${0.42 * fade})`);
				grad.addColorStop(1, "rgba(238, 124, 55, 0)");
			} else {
				grad.addColorStop(0, `rgba(217, 108, 39, ${0.65 * fade})`);
				grad.addColorStop(0.4, `rgba(184, 121, 20, ${0.28 * fade})`);
				grad.addColorStop(1, "rgba(184, 121, 20, 0)");
			}

			ctx.globalAlpha = 1;
			ctx.strokeStyle = grad;
			ctx.lineWidth = 1.6;
			ctx.lineCap = "round";
			ctx.beginPath();
			ctx.moveTo(m.x, m.y);
			ctx.lineTo(tx, ty);
			ctx.stroke();
		}

		ctx.globalAlpha = 1;
	}

	function tick(ts: number) {
		if (!isDocumentVisible || (!isStageVisible && tntPhase === "idle" && pickedIndex === null)) {
			rafId = 0;
			lastTs = 0;
			return;
		}
		if (!lastTs) lastTs = ts;
		const dt = Math.min(0.04, Math.max(0.001, (ts - lastTs) / 1000));
		lastTs = ts;
		const nowSec = ts / 1000;

		// Smooth cursor-anchored wheel zoom easing
		let cameraMoved = false;
		if (viewMode === "cosmos" && pickedIndex === null && !isPinching) {
			const zoomDiff = camZoomTarget - camZoom;
			if (Math.abs(zoomDiff) > 0.0005) {
				const step = camZoom + zoomDiff * (1 - Math.exp(-dt * 15));
				applyZoomAtPoint(step, zoomAnchorX, zoomAnchorY);
				cameraMoved = true;
			} else if (camZoom !== camZoomTarget) {
				applyZoomAtPoint(camZoomTarget, zoomAnchorX, zoomAnchorY);
				cameraMoved = true;
			}
		}

		// Indirect X / Y Decoupled Camera Rig (Virtual Joystick -> Critically-Damped 2nd-Order Spring)
		const physDt = Math.min(dt, 0.033);
		if (viewMode === "cosmos" && pickedIndex === null && !isPinching) {
			if (!isPanningSky) {
				if (camFocusTarget) {
					if (camFocusTarget.cardIndex !== undefined) {
						const tracked = driftStates[camFocusTarget.cardIndex];
						if (tracked) {
							const hudOffsetY = (stageH * 0.04) / Math.max(camZoom, 0.5);
							camFocusTarget.x = camX + wrapDelta(tracked.x - camX, worldW);
							camFocusTarget.y = camY + wrapDelta(tracked.y - camY, worldH) - hudOffsetY;
						}
					}
					camTargetX = camFocusTarget.x;
					camTargetY = camFocusTarget.y;
					if (
						Math.hypot(camTargetX - camX, camTargetY - camY) < 1.2 &&
						Math.hypot(camVelX, camVelY) < 12
					) {
						camFocusTarget = null;
					}
				} else if (Math.abs(camVx) > 1.5 || Math.abs(camVy) > 1.5) {
					camTargetX += camVx * physDt;
					camTargetY += camVy * physDt;
					const throwDecay = Math.exp(-physDt * 3.6);
					camVx *= throwDecay;
					camVy *= throwDecay;
				} else {
					camVx = 0;
					camVy = 0;
				}
			}

			// Independent X & Y spring-damper pursuit of the invisible virtual target
			const camErrX = camTargetX - camX;
			const camErrY = camTargetY - camY;
			if (
				Math.abs(camErrX) > 0.06 ||
				Math.abs(camErrY) > 0.06 ||
				Math.abs(camVelX) > 0.6 ||
				Math.abs(camVelY) > 0.6
			) {
				const omega = isPanningSky ? 21.5 : camFocusTarget ? 10.5 : 14.0;
				const zeta = 0.96;
				const ax = omega * omega * camErrX - 2 * zeta * omega * camVelX;
				const ay = omega * omega * camErrY - 2 * zeta * omega * camVelY;

				camVelX += ax * physDt;
				camVelY += ay * physDt;
				camX += camVelX * physDt;
				camY += camVelY * physDt;

				// Smooth rig acceleration exposed to every card's X/Y inertial null layer
				const accelBlend = 1 - Math.exp(-physDt * 18);
				camRigAx += (clamp(ax, -9500, 9500) - camRigAx) * accelBlend;
				camRigAy += (clamp(ay, -9500, 9500) - camRigAy) * accelBlend;
				cameraMoved = true;
			} else {
				camX = camTargetX;
				camY = camTargetY;
				camVelX = 0;
				camVelY = 0;
				const zeroBlend = Math.exp(-physDt * 14);
				camRigAx *= zeroBlend;
				camRigAy *= zeroBlend;
				if (Math.abs(camRigAx) < 1) camRigAx = 0;
				if (Math.abs(camRigAy) < 1) camRigAy = 0;
			}
		} else {
			camRigAx *= Math.exp(-physDt * 14);
			camRigAy *= Math.exp(-physDt * 14);
		}

		if (starCtx) {
			// On mobile in grid overview (idle), render background starfield at 30fps to save GPU/battery
			const shouldThrottleStars = isMobile && viewMode === "grid" && tntPhase === "idle";
			if (!shouldThrottleStars || (starFrameSkip = (starFrameSkip + 1) & 1) === 0) {
				drawStarfield(starCtx, nowSec, shouldThrottleStars ? dt * 2 : dt);
			}
		}

		// Vanilla Minecraft TNT Cannon Launch (bottom-center) -> Stepped White Blink & h^4 Swell -> 16-Frame Pixel Explosion!
		if (tntPhase === "priming") {
			// Finish any remaining explosion sprite chunks smoothly during the 0.92s fuse
			if (!spriteBuildDone) {
				buildMinecraftSpriteChunk(isMobile ? 2 : 4);
			}
			tntElapsed += dt;
			const t = tntElapsed;
			const startY = fxH * 0.52 + 76;
			const launchDur = 0.44;

			// Exact vanilla Minecraft PrimedTnt stepped on/off solid white blink (5-tick cadence ~0.125s per step)
			tntFlashWhite = Math.floor(t / 0.125) % 2 === 0;

			if (t < launchDur) {
				// Single smooth ballistic deceleration arc straight into center (zero extra hop!)
				const u = t / launchDur;
				const easeOut = 1 - Math.pow(1 - u, 2.6);
				const arcLift = Math.sin(u * Math.PI) * 56 * (1 - u * 0.45);
				tntPosX = 0;
				tntPosY = startY * (1 - easeOut) - arcLift;
				tntScale = 1.52 - 0.52 * easeOut;
				tntRotX = -38 + 14 * easeOut;
				tntRotY = 22 + 16 * easeOut;
				tntRotZ = -8 * (1 - easeOut);
				tntJitterX = 0;
				tntJitterY = 0;
				tntShadowOpacity = clamp((u - 0.3) / 0.7, 0, 1) * 0.54;
				tntShadowScale = 0.5 + easeOut * 0.5;
			} else {
				// Vanilla Minecraft TntRenderer final h^4 swell right before detonation!
				const fuseT = t - launchDur;
				const fuseDur = TNT_PRIME_DURATION - launchDur;
				const fuseProg = clamp(fuseT / fuseDur, 0, 1);
				tntPosX = 0;
				tntPosY = 0;
				tntRotX = -24;
				tntRotY = 38 + fuseT * 14;
				tntRotZ = 0;
				// Vanilla TntRenderer: scale = 1.0 + h^4 * 0.38 in the final moments before boom
				const h = clamp((fuseProg - 0.12) / 0.88, 0, 1);
				tntScale = 1 + h * h * h * h * 0.38;
				tntJitterX = 0;
				tntJitterY = 0;
				tntShadowOpacity = 0.56;
				tntShadowScale = tntScale;
			}

			// Emit vanilla gray pixel smoke puffs trailing from the TNT fuse
			tntSparkAccum += dt;
			while (tntSparkAccum >= 0.045) {
				tntSparkAccum -= 0.045;
				spawnFuseSmoke();
			}

			if (tntElapsed >= TNT_PRIME_DURATION) {
				detonateTntIntoCosmos();
			}
		} else if (tntPhase === "exploding") {
			tntElapsed += dt;
			if (blastFlashAlpha > 0) {
				blastFlashAlpha = Math.max(0, blastFlashAlpha - dt * 4.5);
			}
			if (tntElapsed > 1.25 && mcParticles.length === 0) {
				tntPhase = "idle";
				blastFlashAlpha = 0;
			}
		}

		if (blastShakeActive) {
			blastShakeElapsed += dt;
			const decay = Math.exp(-blastShakeElapsed * 8.5);
			const amp = 13 * decay;
			if (amp < 0.25 || blastShakeElapsed > 0.45) {
				blastShakeActive = false;
				shakeX = 0;
				shakeY = 0;
				if (skyLayerEl) skyLayerEl.style.transform = "";
			} else {
				shakeX = Math.sin(blastShakeElapsed * 74) * amp;
				shakeY = Math.cos(blastShakeElapsed * 61 + 0.9) * amp * 0.85;
				if (skyLayerEl) {
					skyLayerEl.style.transform = `translate3d(${shakeX.toFixed(1)}px, ${shakeY.toFixed(1)}px, 0)`;
				}
			}
		}

		if (fxCtx) {
			if (mcParticles.length > 0) {
				drawBlastFx(fxCtx, dt);
			} else if (fxHasContent) {
				fxCtx.clearRect(0, 0, fxW, fxH);
				fxHasContent = false;
			}
		}

		// Unified Force-Accumulated Rigid-Body Drift + Per-Card Decoupled X/Y Inertial Nulls (Lag & 3D Tilt)
		if (viewMode === "cosmos" && driftStates.length > 0 && !prefersReducedMotion) {
			let changed = false;
			const len = driftStates.length;

			for (let i = 0; i < len; i++) {
				const d = driftStates[i];
				const recall = tagRecallTargets.get(i);
				const cardPaused =
					!recall &&
					(paused ||
						pickedIndex !== null ||
						(!isPanningSky && !isPinching && hoveredIndex === i));

				let fx = 0;
				let fy = 0;

				if (recall && pickedIndex === null) {
					// 1) Tag-recall gravitational spring attraction + critical damping (continuous with momentum!)
					const rdx = wrapDelta(recall.tx - d.x, worldW);
					const rdy = wrapDelta(recall.ty - d.y, worldH);
					const rdist = Math.hypot(rdx, rdy);
					const rspd = Math.hypot(d.vx, d.vy);
					if (rdist < 2.2 && rspd < 18) {
						d.x = posMod(recall.tx, worldW);
						d.y = posMod(recall.ty, worldH);
						d.vx *= 0.25;
						d.vy *= 0.25;
						d.resumeRamp = 0;
						tagRecallTargets.delete(i);
					} else {
						const pullK = 28 * d.mass;
						const dampC = 9.8 * d.mass;
						fx += rdx * pullK - d.vx * dampC;
						fy += rdy * pullK - d.vy * dampC;
						if (rdist > 14) {
							d.heading = Math.atan2(rdy, rdx);
						}
					}
				} else if (!cardPaused) {
					// 2) Organic zero-gravity meandering thrust (smooth force toward desired drift velocity)
					if (d.resumeRamp < 1) {
						d.resumeRamp = Math.min(1, d.resumeRamp + physDt / 0.35);
					}
					const ramp = d.resumeRamp * d.resumeRamp;
					const dtEff = physDt * ramp;
					d.driftTime += dtEff;

					const steer =
						Math.sin(d.driftTime * d.wanderFreq + d.wanderPhase) * 0.34 +
						Math.cos(d.driftTime * d.wanderFreq * 0.53 + d.tiltPhase) * 0.22;
					d.heading += steer * dtEff;

					const desiredVx = Math.cos(d.heading) * d.speed * ramp;
					const desiredVy = Math.sin(d.heading) * d.speed * ramp;
					const dragK = 3.1 * d.mass;
					fx += (desiredVx - d.vx) * dragK;
					fy += (desiredVy - d.vy) * dragK;
				} else {
					d.resumeRamp = 0;
					// Smoothly brake residual velocity when hovered or paused
					const brakeK = 8.5 * d.mass;
					fx -= d.vx * brakeK;
					fy -= d.vy * brakeK;
				}

				// 3) Soft inter-card repulsion force (unified for both drift & gentle separation during recall)
				const curSpeed = Math.hypot(d.vx, d.vy);
				const sepWeight = clamp(1 - curSpeed / 260, 0, 1) * (recall ? 0.42 : 1);
				if (sepWeight > 0.02 && (!cardPaused || curSpeed > 2)) {
					for (let j = 0; j < len; j++) {
						if (i === j) continue;
						const o = driftStates[j];
						const dx = wrapDelta(d.x - o.x, worldW);
						const dy = wrapDelta(d.y - o.y, worldH);
						const nx = dx / 210;
						const ny = dy / 112;
						const d2 = nx * nx + ny * ny;
						if (d2 > 0.0001 && d2 < 1) {
							const dist = Math.sqrt(d2);
							const push = (1 - dist) * 78 * sepWeight * d.mass;
							fx += (nx / dist) * push;
							fy += (ny / dist) * push;
						}
					}
				}

				// Integrate card translational forces (F = m * a)
				const axCard = fx / d.mass;
				const ayCard = fy / d.mass;
				d.vx += axCard * physDt;
				d.vy += ayCard * physDt;

				if (cardPaused && Math.hypot(d.vx, d.vy) < 0.35) {
					d.vx = 0;
					d.vy = 0;
				}

				if (d.vx !== 0 || d.vy !== 0) {
					d.x = posMod(d.x + d.vx * physDt, worldW);
					d.y = posMod(d.y + d.vy * physDt, worldH);
					changed = true;
				}

				// Keep legacy blastScaleRatio easing smooth after TNT launch
				if (Math.abs(d.blastScaleRatio - 1) > 0.001) {
					d.blastScaleRatio = 1 + (d.blastScaleRatio - 1) * Math.exp(-physDt * 6.2);
					changed = true;
				} else {
					d.blastScaleRatio = 1;
				}

				// 4) Independent X & Y Virtual Null Objects (Inertial Lag + Weighty 3D Micro-Tilt)
				// Driven by camera joystick acceleration (-camRigA * mass) + subtle own impulse
				const inertDriveX = clamp(
					(-camRigAx * 0.011 * d.mass) + clamp(axCard * 0.003, -240, 240),
					-2200,
					2200,
				);
				const inertDriveY = clamp(
					(-camRigAy * 0.011 * d.mass) + clamp(ayCard * 0.003, -240, 240),
					-2200,
					2200,
				);
				const nullK = 108 / Math.sqrt(d.mass);
				const nullC = 15.8;
				const nullAx = nullK * (0 - d.nullX) - nullC * d.nullVx + inertDriveX;
				const nullAy = nullK * (0 - d.nullY) - nullC * d.nullVy + inertDriveY;

				if (
					Math.abs(inertDriveX) > 2 ||
					Math.abs(inertDriveY) > 2 ||
					Math.abs(d.nullX) > 0.04 ||
					Math.abs(d.nullY) > 0.04 ||
					Math.abs(d.nullVx) > 0.25 ||
					Math.abs(d.nullVy) > 0.25
				) {
					d.nullVx += nullAx * physDt;
					d.nullVy += nullAy * physDt;
					d.nullX = clamp(d.nullX + d.nullVx * physDt, -38, 38);
					d.nullY = clamp(d.nullY + d.nullVy * physDt, -38, 38);
					changed = true;
				} else {
					d.nullX = 0;
					d.nullY = 0;
					d.nullVx = 0;
					d.nullVy = 0;
				}

				// Map decoupled X / Y lag & surge velocity to subtle weightless 3D attitude
				const targetTiltY = isMobile
					? 0
					: clamp(d.nullX * 0.34 + d.vx * 0.0085, -11.5, 11.5);
				const targetTiltX = isMobile
					? 0
					: clamp(-d.nullY * 0.28 - d.vy * 0.007, -9.5, 9.5);
				const tiltBlend = 1 - Math.exp(-physDt * 12);
				if (
					Math.abs(targetTiltX - d.tiltX) > 0.03 ||
					Math.abs(targetTiltY - d.tiltY) > 0.03
				) {
					d.tiltX += (targetTiltX - d.tiltX) * tiltBlend;
					d.tiltY += (targetTiltY - d.tiltY) * tiltBlend;
					changed = true;
				} else {
					d.tiltX = targetTiltX;
					d.tiltY = targetTiltY;
				}

				const targetTilt =
					d.baseTilt +
					Math.sin(d.driftTime * (d.wanderFreq * 1.4) + d.tiltPhase) * 2.1 +
					clamp(d.nullX * 0.09, -3.5, 3.5);
				if (Math.abs(d.blastSpin) > 0.25 || Math.abs(targetTilt - d.renderTilt) > 0.08) {
					d.renderTilt += d.blastSpin * physDt;
					d.blastSpin *= Math.exp(-physDt * 4.4);
					d.renderTilt += (targetTilt - d.renderTilt) * (1 - Math.exp(-physDt * 3.2));
					changed = true;
				} else {
					d.blastSpin = 0;
					d.renderTilt = targetTilt;
				}
			}

			if (changed || cameraMoved) {
				applyDriftCardTransforms();
			}
		} else if (cameraMoved && viewMode === "cosmos") {
			applyDriftCardTransforms();
		}

		// Unified Seamless FLIP Pickup / Return & Velocity-Continuous Spring Auto-Leveling
		if (pickedIndex !== null) {
			if (pickupPhase === "entering") {
				animElapsed += dt;

				// Continuous critically-damped 2nd-order spring (crisp, lively lift, zero pull-back twitch!)
				const omega = 13.4;
				const zeta = 0.97;
				const springAcc =
					omega * omega * (1 - enterSpringP) - 2 * zeta * omega * enterSpringV;
				enterSpringV += springAcc * dt;
				enterSpringP += enterSpringV * dt;
				const p = clamp(enterSpringP, 0, 1);

				const arcP = Math.sin(p * Math.PI);
				cardPosX = originX + (openCenterX - originX) * p;
				cardPosY =
					originY +
					(openCenterY - originY) * p -
					arcP * enterArcLift;
				cardScale = originScale * Math.pow(1 / Math.max(0.05, originScale), p);
				cardRotZ = originRotZ * (1 - p);
				cardOpacity = originOpacity + (1 - originOpacity) * Math.min(1, p * 1.8);
				backdropAlpha = clamp(p * 1.06, 0, 1);

				// Velocity-coupled 3D aerodynamic lift that levels seamlessly to 0° at arrival
				const speedFactor = clamp(enterSpringV / 5.2, 0, 1);
				const targetPitch = speedFactor * 9.5;
				const targetYaw = speedFactor * 11 * flightDirY;
				const ax = 185 * (targetPitch - rotX) - 27 * velX;
				const ay = 185 * (targetYaw - rotY) - 27 * velY;
				velX += ax * dt;
				velY += ay * dt;
				rotX += velX * dt;
				rotY += velY * dt;

				const distLeft = Math.hypot(
					openCenterX - cardPosX,
					openCenterY - cardPosY,
				);
				const scalePxLeft = Math.abs(1 - cardScale) * pickedCardW;
				const rotLeft = Math.abs(rotX) + Math.abs(rotY);
				if (
					(scalePxLeft < 0.3 && distLeft < 0.3 && rotLeft < 0.2) ||
					animElapsed >= 0.74
				) {
					cardPosX = openCenterX;
					cardPosY = openCenterY;
					cardScale = 1;
					cardRotZ = 0;
					cardOpacity = 1;
					rotX = 0;
					rotY = 0;
					velX = 0;
					velY = 0;
					backdropAlpha = 1;
					pickupPhase = "open";
				}
			} else if (pickupPhase === "closing") {
				animElapsed += dt;

				// Continuous critically-damped 2nd-order spring (C∞ smooth, crisp return, zero bounce-back!)
				const omega = closeNeedsFlip ? 11.4 : 13.0;
				const zeta = 0.97;
				const springAcc =
					omega * omega * (1 - closeSpringP) - 2 * zeta * omega * closeSpringV;
				closeSpringV += springAcc * dt;
				closeSpringP += closeSpringV * dt;
				const p = clamp(closeSpringP, 0, 1);

				const arcP = Math.sin(p * Math.PI);
				cardPosX = closeStartPosX + (closeTargetPosX - closeStartPosX) * p;
				cardPosY =
					closeStartPosY +
					(closeTargetPosY - closeStartPosY) * p -
					arcP * closeArcLift;
				cardScale =
					closeStartScale *
					Math.pow(
						Math.max(0.05, closeTargetScale) / Math.max(0.05, closeStartScale),
						p,
					);
				cardRotZ = closeStartRotZ + (closeTargetRotZ - closeStartRotZ) * p;
				cardOpacity =
					closeStartOpacity + (closeTargetOpacity - closeStartOpacity) * p;
				backdropAlpha = closeStartBackdrop * Math.pow(Math.max(0, 1 - p), 1.35);

				// Velocity-coupled 3D aerodynamic banking: card tilts smoothly from its own real speed and flattens organically on arrival
				const speedFactor = clamp(closeSpringV / 4.8, 0, 1);
				if (closeNeedsFlip) {
					const flipSpan = Math.max(1, Math.abs(closeTargetRotY - closeStartRotY));
					const flipProg = clamp(
						1 - Math.abs(closeTargetRotY - rotY) / flipSpan,
						0,
						1,
					);
					const targetPitch = Math.sin(flipProg * Math.PI) * 11;
					const ay = 145 * (closeTargetRotY - rotY) - 23.0 * velY;
					const ax = 160 * (targetPitch - rotX) - 24.5 * velX;
					velY += ay * dt;
					velX += ax * dt;
					rotY += velY * dt;
					rotX += velX * dt;
				} else {
					const targetPitch = -speedFactor * 9.5;
					const targetYaw = closeTargetRotY + speedFactor * 10.5 * closeBankDir;
					const ax = 180 * (targetPitch - rotX) - 26.5 * velX;
					const ay = 180 * (targetYaw - rotY) - 26.5 * velY;
					velX += ax * dt;
					velY += ay * dt;
					rotX += velX * dt;
					rotY += velY * dt;
				}

				const distLeft = Math.hypot(
					closeTargetPosX - cardPosX,
					closeTargetPosY - cardPosY,
				);
				const scalePxLeft = Math.abs(closeTargetScale - cardScale) * pickedCardW;
				const rotLeft = Math.abs(rotX) + Math.abs(closeTargetRotY - rotY);
				if (
					(scalePxLeft < 0.3 && distLeft < 0.35 && rotLeft < 0.3) ||
					animElapsed >= 0.76
				) {
					pickedIndex = null;
					pickupPhase = "idle";
					backdropAlpha = 0;
					cardOpacity = 1;
					velX = 0;
					velY = 0;
				}
			} else if (pickupPhase === "open" && !isDragging) {
				if (autoLeveling) {
					const stiffness = 82;
					const damping = 16.5;

					const ax = -stiffness * rotX - damping * velX;
					const ay = stiffness * (levelTargetY - rotY) - damping * velY;

					velX += ax * dt;
					velY += ay * dt;
					rotX += velX * dt;
					rotY += velY * dt;

					if (
						Math.abs(rotX) < 0.05 &&
						Math.abs(levelTargetY - rotY) < 0.05 &&
						Math.abs(velX) < 0.4 &&
						Math.abs(velY) < 0.4
					) {
						rotX = 0;
						rotY = levelTargetY;
						velX = 0;
						velY = 0;
						autoLeveling = false;
					}
				} else {
					if (Math.abs(velX) > 0.5 || Math.abs(velY) > 0.5) {
						rotY += velY * dt;
						rotX = clamp(rotX + velX * dt, -75, 75);

						// Gentle speed-adaptive air drag: weighted physical feel without spinning wildly
						const speedNorm = Math.min(1, Math.abs(velY) / 950);
						const dragY = 4.0 - speedNorm * 0.9;
						velY *= Math.exp(-dt * dragY);
						velX *= Math.exp(-dt * 4.8);

						// Dynamic specular glare shimmer synced with inertial spin
						glareX = 50 + Math.sin((rotY * Math.PI) / 180) * 42;
						glareY = 44 - Math.sin((rotX * Math.PI) / 180) * 30;
					} else {
						velX = 0;
						velY = 0;
					}

					if (pendingAutoLevel) {
						if (Math.abs(velY) <= 115 && Math.abs(velX) <= 115) {
							releaseElapsed += dt;
							if (releaseElapsed >= AUTO_LEVEL_DELAY) {
								pendingAutoLevel = false;
								autoLeveling = true;
								levelTargetY = Math.round(rotY / 180) * 180;
							}
						} else {
							releaseElapsed = 0;
						}
					}
				}
			}
		}

		rafId = requestAnimationFrame(tick);
	}

	function computeCardAnchor(
		index: number,
		forReturn: boolean,
		sourceEl?: HTMLElement | null,
	): CardAnchor {
		// Measure exact coordinates relative to the fixed backdrop's top-left (immune to scrollbar width!)
		const bRect = backdropEl?.getBoundingClientRect();
		const baseLeft = bRect ? bRect.left : 0;
		const baseTop = bRect ? bRect.top : 0;

		if (viewMode === "cosmos" && driftStates[index] && stageEl) {
			const d = driftStates[index];
			const matched = matchesTag(friends[index]);
			const { sx, sy, seamFade } = getCardScreenPos(d);
			const baseOp = !matched
				? 0.1
				: forReturn
					? d.baseOpacity
					: hoveredIndex === index
						? 1
						: d.baseOpacity;

			// Read exact live rendered center directly from the DOM card element (works even when visibility: hidden!)
			const cardEl =
				sourceEl ||
				(stageEl.querySelector(`[data-drift-card="${index}"]`) as HTMLElement | null);
			const mappedScale =
				(DRIFT_CARD_W * DRIFT_BASE_SCALE * d.depth * camZoom) / pickedCardW;
			if (cardEl && cardEl.style.transform) {
				const rect = cardEl.getBoundingClientRect();
				return {
					x: rect.left + rect.width / 2 - baseLeft,
					y: rect.top + rect.height / 2 - baseTop,
					scale: mappedScale,
					rotZ: d.renderTilt,
					opacity: baseOp * seamFade,
				};
			}

			const stageRect = stageEl.getBoundingClientRect();
			return {
				x: stageRect.left + sx - baseLeft,
				y: stageRect.top + sy - baseTop,
				scale: mappedScale,
				rotZ: d.renderTilt,
				opacity: baseOp * seamFade,
			};
		}

		const el =
			sourceEl ||
			(stageEl?.querySelector(`[data-grid-card="${index}"]`) as HTMLElement | null);
		if (el) {
			const rect = el.getBoundingClientRect();
			return {
				x: rect.left + rect.width / 2 - baseLeft,
				y: rect.top + rect.height / 2 - baseTop,
				scale: clamp(rect.width / pickedCardW, 0.15, 1.2),
				rotZ: 0,
				opacity: 1,
			};
		}

		const vc = getViewportCenter();
		return {
			x: vc.cx,
			y: vc.cy + 40,
			scale: (DRIFT_CARD_W * DRIFT_BASE_SCALE) / pickedCardW,
			rotZ: 0,
			opacity: 1,
		};
	}

	function pickUpCard(index: number, sourceEl?: HTMLElement | null) {
		settleEntranceNow();
		camVx = 0;
		camVy = 0;
		camFocusTarget = null;
		camZoomTarget = camZoom;
		bringCardToFront(index);

		updatePickedDimensions();
		const vc = getViewportCenter();
		openCenterX = Math.round(vc.cx);
		openCenterY = Math.round(vc.cy);

		const anchor = computeCardAnchor(index, false, sourceEl);
		originX = anchor.x;
		originY = anchor.y;
		originScale = anchor.scale;
		originRotZ = anchor.rotZ;
		originOpacity = anchor.opacity;
		flightDirY = originX >= openCenterX ? -1 : 1;
		const enterDist = Math.hypot(openCenterX - originX, openCenterY - originY);
		enterArcLift = Math.min(22, Math.max(6, enterDist * 0.055));
		enterSpringP = 0;
		enterSpringV = 1.4;

		pickedIndex = index;
		isDragging = false;
		pendingAutoLevel = false;
		autoLeveling = false;
		releaseElapsed = 0;
		velX = 0;
		velY = 0;
		glareX = 48;
		glareY = 32;

		if (prefersReducedMotion) {
			cardPosX = openCenterX;
			cardPosY = openCenterY;
			cardScale = 1;
			cardRotZ = 0;
			cardOpacity = 1;
			rotX = 0;
			rotY = 0;
			backdropAlpha = 1;
			pickupPhase = "open";
			return;
		}

		cardPosX = originX;
		cardPosY = originY;
		cardScale = originScale;
		cardRotZ = originRotZ;
		cardOpacity = originOpacity;
		rotX = 0;
		rotY = 0;
		backdropAlpha = 0;
		animElapsed = 0;
		pickupPhase = "entering";
		resumeLoop();
	}

	function releaseCard() {
		if (pickedIndex === null || pickupPhase === "closing") return;
		isDragging = false;
		pendingAutoLevel = false;
		autoLeveling = false;
		hoveredIndex = null;

		if (prefersReducedMotion) {
			pickedIndex = null;
			pickupPhase = "idle";
			backdropAlpha = 0;
			cardOpacity = 1;
			velX = 0;
			velY = 0;
			return;
		}

		// Preserve damped residual angular velocity for seamless physical continuity if released mid-spin
		velX = clamp(velX * 0.45, -240, 240);
		velY = clamp(velY * 0.45, -420, 420);

		const dest = computeCardAnchor(pickedIndex, true);
		closeTargetPosX = dest.x;
		closeTargetPosY = dest.y;
		closeTargetScale = dest.scale;
		closeTargetRotZ = dest.rotZ;
		closeTargetOpacity = dest.opacity;

		closeStartPosX = cardPosX;
		closeStartPosY = cardPosY;
		closeStartScale = cardScale;
		closeStartRotZ = cardRotZ;
		closeStartOpacity = cardOpacity;
		closeStartRotX = rotX;
		closeStartRotY = rotY;
		closeTargetRotY = Math.round(rotY / 360) * 360;
		closeNeedsFlip = Math.abs(closeTargetRotY - closeStartRotY) > 20;
		closeDuration = closeNeedsFlip ? 0.48 : 0.4;
		closeStartBackdrop = backdropAlpha;
		closeStartGlare = pickupPhase === "open" ? 1 : clamp(backdropAlpha, 0, 1);
		const travelDist = Math.hypot(
			closeTargetPosX - closeStartPosX,
			closeTargetPosY - closeStartPosY,
		);
		closeArcLift = Math.min(24, Math.max(8, travelDist * 0.06));
		closeBankDir = closeTargetPosX >= closeStartPosX ? 1 : -1;
		closeSpringP = 0;
		closeSpringV = 1.15;

		animElapsed = 0;
		pickupPhase = "closing";
	}

	// =========================================================================
	// Mouse Wheel Zoom (Desktop + Trackpad Pinch)
	// =========================================================================
	function handleSkyWheel(e: WheelEvent) {
		settleEntranceNow();
		if (viewMode !== "cosmos" || pickedIndex !== null || !stageEl) return;
		e.preventDefault();

		const rect = stageEl.getBoundingClientRect();
		zoomAnchorX = e.clientX - rect.left;
		zoomAnchorY = e.clientY - rect.top;
		camFocusTarget = null;

		// Normalize delta across pixel / line / page modes & trackpad pinch (ctrlKey)
		let dy = e.deltaY;
		if (e.deltaMode === 1) dy *= 32;
		else if (e.deltaMode === 2) dy *= 240;

		const sensitivity = e.ctrlKey ? 0.0085 : 0.00145;
		const factor = Math.exp(-dy * sensitivity);
		camZoomTarget = clamp(camZoomTarget * factor, MIN_ZOOM, MAX_ZOOM);
	}

	// =========================================================================
	// Full-Screen Cosmos Roaming Pan + Mobile Two-Finger Pinch Zoom Handlers
	// =========================================================================
	function getTwoPointerMetrics() {
		const pts = Array.from(activePointers.values());
		const p1 = pts[0];
		const p2 = pts[1];
		const rect = stageEl?.getBoundingClientRect();
		const ox = rect ? rect.left : 0;
		const oy = rect ? rect.top : 0;
		return {
			dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
			midX: (p1.x + p2.x) / 2 - ox,
			midY: (p1.y + p2.y) / 2 - oy,
		};
	}

	function handleSkyPointerDown(e: PointerEvent) {
		settleEntranceNow();
		if (viewMode !== "cosmos" || pickedIndex !== null) return;
		if (e.pointerType === "mouse" && e.button !== 0) return;

		activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		camVx = 0;
		camVy = 0;
		camFocusTarget = null;
		// Anchor virtual joystick smoothly to current camera position on grab
		camTargetX = camX;
		camTargetY = camY;

		if (activePointers.size === 1) {
			isSkyPointerDown = true;
			isPanningSky = false;
			isPinching = false;
			suppressNextCardClick = false;
			skyPointerId = e.pointerId;
			panStartX = e.clientX;
			panStartY = e.clientY;
			panLastX = e.clientX;
			panLastY = e.clientY;
			panLastTs = performance.now();
		} else if (activePointers.size === 2) {
			// Enter two-finger pinch-to-zoom + pan mode
			isPinching = true;
			isPanningSky = true;
			suppressNextCardClick = true;
			hoveredIndex = null;
			camZoomTarget = camZoom;
			const m = getTwoPointerMetrics();
			lastPinchDist = Math.max(10, m.dist);
			lastPinchMidX = m.midX;
			lastPinchMidY = m.midY;
			try {
				skyLayerEl?.setPointerCapture(e.pointerId);
			} catch {
				// ignore
			}
		}
	}

	function handleSkyPointerMove(e: PointerEvent) {
		if (!activePointers.has(e.pointerId)) return;
		if (e.pointerType === "mouse" && (e.buttons & 1) === 0) {
			handleSkyPointerUp(e);
			return;
		}

		activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

		// Two-finger mobile pinch zoom + simultaneous two-finger pan
		if (activePointers.size >= 2) {
			const m = getTwoPointerMetrics();
			const dist = Math.max(10, m.dist);

			if (!isPinching) {
				isPinching = true;
				isPanningSky = true;
				suppressNextCardClick = true;
				hoveredIndex = null;
				lastPinchDist = dist;
				lastPinchMidX = m.midX;
				lastPinchMidY = m.midY;
				return;
			}

			// Pan by midpoint movement first
			const panDx = m.midX - lastPinchMidX;
			const panDy = m.midY - lastPinchMidY;
			camX -= panDx / camZoom;
			camY -= panDy / camZoom;
			camTargetX = camX;
			camTargetY = camY;
			camVelX = 0;
			camVelY = 0;

			// Zoom smoothly around current finger midpoint
			const ratio = dist / Math.max(10, lastPinchDist);
			const nextZoom = clamp(camZoom * ratio, MIN_ZOOM, MAX_ZOOM);
			applyZoomAtPoint(nextZoom, m.midX, m.midY);
			camZoomTarget = camZoom;

			lastPinchDist = dist;
			lastPinchMidX = m.midX;
			lastPinchMidY = m.midY;
			applyDriftCardTransforms();
			return;
		}

		// Single-pointer sky panning
		if (!isSkyPointerDown || e.pointerId !== skyPointerId) return;

		const totalDist = Math.hypot(e.clientX - panStartX, e.clientY - panStartY);
		if (!isPanningSky) {
			if (totalDist < 6) return;
			isPanningSky = true;
			suppressNextCardClick = true;
			hoveredIndex = null;
			try {
				skyLayerEl?.setPointerCapture(e.pointerId);
			} catch {
				// ignore
			}
			panLastX = e.clientX;
			panLastY = e.clientY;
			panLastTs = performance.now();
			return;
		}

		const now = performance.now();
		const dt = Math.max(0.004, Math.min(0.05, (now - panLastTs) / 1000));
		panLastTs = now;

		const dx = e.clientX - panLastX;
		const dy = e.clientY - panLastY;
		panLastX = e.clientX;
		panLastY = e.clientY;

		// Drive the invisible virtual joystick target (X & Y decoupled) rather than snapping camX/camY directly
		camTargetX -= dx / camZoom;
		camTargetY -= dy / camZoom;

		const instVx = clamp(-dx / (dt * camZoom), -2200, 2200);
		const instVy = clamp(-dy / (dt * camZoom), -2200, 2200);
		camVx = camVx * 0.55 + instVx * 0.45;
		camVy = camVy * 0.55 + instVy * 0.45;
	}

	function handleSkyPointerUp(e: PointerEvent) {
		if (!activePointers.has(e.pointerId)) return;
		activePointers.delete(e.pointerId);

		try {
			if (skyLayerEl?.hasPointerCapture(e.pointerId)) {
				skyLayerEl.releasePointerCapture(e.pointerId);
			}
		} catch {
			// ignore
		}

		// If dropping from 2 fingers back to 1 finger, seamlessly hand off to single-finger pan
		if (activePointers.size === 1) {
			const [remId, remPos] = Array.from(activePointers.entries())[0];
			isPinching = false;
			isSkyPointerDown = true;
			isPanningSky = true;
			suppressNextCardClick = true;
			skyPointerId = remId;
			panLastX = remPos.x;
			panLastY = remPos.y;
			panLastTs = performance.now();
			camVx = 0;
			camVy = 0;
			return;
		}

		if (activePointers.size === 0) {
			const wasPanning = isPanningSky || isPinching;
			isSkyPointerDown = false;
			isPanningSky = false;
			isPinching = false;
			skyPointerId = -1;

			if (wasPanning) {
				if (performance.now() - panLastTs > 90) {
					camVx = 0;
					camVy = 0;
				}
				setTimeout(() => {
					suppressNextCardClick = false;
				}, 40);
			}
		}
	}

	function handleDriftCardClick(idx: number, el: HTMLElement) {
		if (suppressNextCardClick) {
			suppressNextCardClick = false;
			return;
		}
		pickUpCard(idx, el);
	}

	// =========================================================================
	// 3D Picked Card Drag & Spin Handlers
	// =========================================================================
	function handleCardPointerDown(e: PointerEvent) {
		const target = e.target as HTMLElement | null;
		if (target?.closest("a")) return;
		if (pickupPhase === "closing") return;

		if (pickupPhase === "entering") {
			cardPosX = openCenterX;
			cardPosY = openCenterY;
			cardScale = 1;
			cardRotZ = 0;
			cardOpacity = 1;
			backdropAlpha = 1;
			pickupPhase = "open";
		}

		isDragging = true;
		pendingAutoLevel = false;
		autoLeveling = false;
		releaseElapsed = 0;
		velX = 0;
		velY = 0;
		dragSamples = [];
		lastPointerX = e.clientX;
		lastPointerY = e.clientY;
		lastPointerTs = performance.now();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}

	function updateGlareFromClientPos(clientX: number, clientY: number) {
		const bRect = backdropEl?.getBoundingClientRect();
		const baseLeft = bRect ? bRect.left : 0;
		const baseTop = bRect ? bRect.top : 0;
		const cardLeft = baseLeft + cardPosX - pickedCardW / 2;
		const cardTop = baseTop + cardPosY - pickedCardH / 2;
		const rawX = ((clientX - cardLeft) / Math.max(1, pickedCardW)) * 100;
		const rawY = ((clientY - cardTop) / Math.max(1, pickedCardH)) * 100;
		// Allow smooth soft tracking past card edges (-35% .. 135%) like a real studio light moving around the card
		glareX = clamp(rawX, -35, 135);
		glareY = clamp(rawY, -35, 135);
	}

	function handleBackdropPointerMove(e: PointerEvent) {
		if (pickupPhase !== "open" || isDragging) return;
		if (Math.abs(velX) > 25 || Math.abs(velY) > 25) return;
		updateGlareFromClientPos(e.clientX, e.clientY);
	}

	function handleCardPointerMove(e: PointerEvent) {
		updateGlareFromClientPos(e.clientX, e.clientY);

		if (!isDragging) return;

		const now = performance.now();
		const dt = Math.max(0.004, Math.min(0.05, (now - lastPointerTs) / 1000));
		lastPointerTs = now;

		const dx = e.clientX - lastPointerX;
		const dy = e.clientY - lastPointerY;
		lastPointerX = e.clientX;
		lastPointerY = e.clientY;

		// Moderate velocity-based rotational acceleration: 1x when slow, capped softly at ~1.48x when fast
		const speedPx = Math.hypot(dx, dy) / dt;
		const accelGain = 1 + Math.min(0.48, Math.pow(speedPx / 1100, 1.15) * 0.28);

		const deltaY = dx * 0.36 * accelGain;
		const deltaX = -dy * 0.28 * Math.min(1.3, accelGain);
		rotY += deltaY;
		rotX = clamp(rotX + deltaX, -75, 75);

		const instVy = clamp(deltaY / dt, -1100, 1100);
		const instVx = clamp(deltaX / dt, -480, 480);
		dragSamples.push({ t: now, vy: instVy, vx: instVx, speedPx });
		const cutoff = now - 90;
		while (dragSamples.length > 0 && dragSamples[0].t < cutoff) {
			dragSamples.shift();
		}
	}

	function handleCardPointerUp(e: PointerEvent) {
		if (!isDragging) return;
		isDragging = false;

		// Compute recency-weighted launch velocity + flick boost from trailing ~95ms window
		const now = performance.now();
		const recent = dragSamples.filter((s) => now - s.t <= 95);
		dragSamples = [];

		if (recent.length > 0) {
			let wSum = 0;
			let vySum = 0;
			let vxSum = 0;
			let peakSpeedPx = 0;
			for (let i = 0; i < recent.length; i++) {
				const s = recent[i];
				const w = 1 - Math.min(0.85, (now - s.t) / 110);
				wSum += w;
				vySum += s.vy * w;
				vxSum += s.vx * w;
				if (s.speedPx > peakSpeedPx) peakSpeedPx = s.speedPx;
			}
			const avgVy = wSum > 0 ? vySum / wSum : 0;
			const avgVx = wSum > 0 ? vxSum / wSum : 0;
			const flickBoost =
				1 + Math.min(0.18, Math.max(0, (peakSpeedPx - 650) / 1800) * 0.18);
			velY = clamp(avgVy * flickBoost, -1150, 1150);
			velX = clamp(avgVx, -420, 420);
		} else {
			velX = 0;
			velY = 0;
		}

		releaseElapsed = 0;
		pendingAutoLevel = true;
		autoLeveling = false;
		try {
			(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
		} catch {
			// ignore
		}
	}

	function handleStageMouseMove(e: MouseEvent) {
		if (!stageEl) return;
		const rect = stageEl.getBoundingClientRect();
		pointerNormX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
		pointerNormY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
	}

	let applyBtnEl: HTMLButtonElement | null = null;
	let applyBackdropEl: HTMLDivElement | null = null;
	let applySheetEl: HTMLDivElement | null = null;
	let applyPhase: "idle" | "opening-start" | "open" | "closing" = "idle";
	let applyFlipDx = 0;
	let applyFlipDy = 0;
	let applyFlipSx = 0.14;
	let applyFlipSy = 0.06;
	let applyBtnW = 104;
	let applyBtnH = 34;
	let applyTimerId: number | null = null;

	function computeApplyFlipFromButton() {
		const vw = document.documentElement.clientWidth || window.innerWidth || 1280;
		const vh = document.documentElement.clientHeight || window.innerHeight || 720;
		const backdropRect = applyBackdropEl?.getBoundingClientRect();
		const centerX = backdropRect
			? backdropRect.left + backdropRect.width / 2
			: vw / 2;
		const centerY = backdropRect
			? backdropRect.top + backdropRect.height / 2
			: vh / 2;
		const modalW = applySheetEl?.offsetWidth || Math.min(vw * 0.95, 1440);
		const modalH = applySheetEl?.offsetHeight || vh * 0.92;
		const rect = applyBtnEl?.getBoundingClientRect();
		if (!rect || rect.width <= 0 || rect.height <= 0) {
			applyFlipDx = vw * 0.35;
			applyFlipDy = -vh * 0.38;
			applyFlipSx = 0.14;
			applyFlipSy = 0.06;
			return;
		}
		applyBtnW = rect.width;
		applyBtnH = rect.height;
		applyFlipDx = rect.left + rect.width / 2 - centerX;
		applyFlipDy = rect.top + rect.height / 2 - centerY;
		applyFlipSx = Math.max(0.05, Math.min(0.5, rect.width / modalW));
		applyFlipSy = Math.max(0.02, Math.min(0.35, rect.height / modalH));
	}

	function lockBodyScroll() {
		const scrollbarW = window.innerWidth - document.documentElement.clientWidth;
		if (scrollbarW > 0) {
			document.body.style.paddingRight = `${scrollbarW}px`;
		}
		document.body.style.overflow = "hidden";
	}

	function unlockBodyScroll() {
		document.body.style.overflow = "";
		document.body.style.paddingRight = "";
	}

	function openApplyModal() {
		if (!hasApplySection || applyPhase === "open" || applyPhase === "opening-start") {
			return;
		}
		if (applyTimerId !== null) {
			window.clearTimeout(applyTimerId);
			applyTimerId = null;
		}
		lockBodyScroll();
		computeApplyFlipFromButton();

		if (prefersReducedMotion) {
			applyPhase = "open";
			return;
		}

		applyPhase = "opening-start";
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				if (applyPhase === "opening-start") {
					applyPhase = "open";
				}
			});
		});
	}

	function closeApplyModal() {
		if (applyPhase === "idle" || applyPhase === "closing") return;
		if (applyTimerId !== null) {
			window.clearTimeout(applyTimerId);
			applyTimerId = null;
		}
		computeApplyFlipFromButton();

		if (prefersReducedMotion) {
			applyPhase = "idle";
			unlockBodyScroll();
			return;
		}

		applyPhase = "closing";
		applyTimerId = window.setTimeout(() => {
			applyTimerId = null;
			applyPhase = "idle";
			unlockBodyScroll();
		}, 540);
	}

	interface WarpPortalState {
		friend: StarFriend;
		href: string;
		host: string;
		accent: string;
		originX: number;
		originY: number;
		maxRadius: number;
		phase:
			| "expanding"
			| "warming"
			| "warping"
			| "canceling"
			| "returning"
			| "returning-converge"
			| "returning-close";
		statusText: string;
		probeDone: boolean;
	}

	const WARP_RETURN_KEY = "tea_friend_warp_return";
	const WARP_RETURN_TTL_MS = 15 * 60 * 1000;

	const WARP_STREAKS = Array.from({ length: 36 }, (_, i) => {
		const angle = i * 10 + (i % 2 === 0 ? 2 : -2);
		const rad = (angle * Math.PI) / 180;
		const cos = Math.max(0.08, Math.abs(Math.cos(rad)));
		const sin = Math.max(0.08, Math.abs(Math.sin(rad)));
		return {
			angle,
			delay: (i % 9) * 14,
			len: 64 + (i % 4) * 26,
			offset: 44 + (i % 3) * 16,
			edgeDist: `calc(min(${(48 / cos).toFixed(2)}vw, ${(48 / sin).toFixed(2)}vh) - ${52 + (i % 3) * 18}px)`,
			shootDist: `calc(min(${(58 / cos).toFixed(2)}vw, ${(58 / sin).toFixed(2)}vh))`,
		};
	});

	let warpPortal: WarpPortalState | null = null;
	let warpTimers: number[] = [];
	let warpAbort: AbortController | null = null;

	function portalToBody(node: HTMLElement) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.remove();
			},
		};
	}

	function clearWarpPending() {
		for (const id of warpTimers) {
			window.clearTimeout(id);
		}
		warpTimers = [];
		if (warpAbort) {
			warpAbort.abort();
			warpAbort = null;
		}
	}

	function saveWarpReturnPayload(portal: WarpPortalState) {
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

	function consumeWarpReturnPayload(): {
		title: string;
		imgurl: string;
		siteurl: string;
		host: string;
		accent: string;
		originX: number;
		originY: number;
	} | null {
		try {
			const raw = sessionStorage.getItem(WARP_RETURN_KEY);
			if (!raw) return null;
			sessionStorage.removeItem(WARP_RETURN_KEY);
			const parsed = JSON.parse(raw);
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

	function openCardInstantly(index: number) {
		if (index < 0 || index >= friends.length) return;
		camVx = 0;
		camVy = 0;
		camFocusTarget = null;
		camZoomTarget = camZoom;
		bringCardToFront(index);
		updatePickedDimensions();

		// Ensure the card's drifting slot is on-screen and its DOM transform is synced BEFORE hiding it,
		// so releaseCard() computes the exact slot anchor instead of an uninitialized (0, 0) rect.
		if (viewMode === "cosmos" && driftStates[index]) {
			const d = driftStates[index];
			const dx = wrapDelta(d.x - camX, worldW);
			const dy = wrapDelta(d.y - camY, worldH);
			const sx = stageW / 2 + dx * camZoom;
			const sy = stageH / 2 + dy * camZoom;
			const margin = 80;
			if (
				sx < margin ||
				sx > stageW - margin ||
				sy < margin ||
				sy > stageH - margin
			) {
				camX = d.x;
				camY = d.y;
				camTargetX = camX;
				camTargetY = camY;
				camVelX = 0;
				camVelY = 0;
			}
			applyDriftCardTransforms();
		}

		const vc = getViewportCenter();
		openCenterX = Math.round(vc.cx);
		openCenterY = Math.round(vc.cy);
		const anchor = computeCardAnchor(index, false, null);
		originX = anchor.x;
		originY = anchor.y;
		originScale = anchor.scale;
		originRotZ = anchor.rotZ;
		originOpacity = anchor.opacity;
		pickedIndex = index;
		isDragging = false;
		pendingAutoLevel = false;
		autoLeveling = false;
		releaseElapsed = 0;
		velX = 0;
		velY = 0;
		glareX = 48;
		glareY = 32;
		cardPosX = openCenterX;
		cardPosY = openCenterY;
		cardScale = 1;
		cardRotZ = 0;
		cardOpacity = 1;
		rotX = 0;
		rotY = 0;
		backdropAlpha = 1;
		pickupPhase = "open";
	}

	function resolveVisibleVisitArrowCenter(): { x: number; y: number } | null {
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

	function playWarpReturn(source: {
		friend: StarFriend;
		href: string;
		host: string;
		accent: string;
		originX: number;
		originY: number;
	}) {
		if (prefersReducedMotion) {
			clearWarpPending();
			warpPortal = null;
			return;
		}
		clearWarpPending();
		const vw = window.innerWidth || 1280;
		const vh = window.innerHeight || 720;
		const ox = Math.min(vw, Math.max(0, source.originX));
		const oy = Math.min(vh, Math.max(0, source.originY));
		const maxRadius =
			Math.hypot(Math.max(ox, vw - ox), Math.max(oy, vh - oy)) + 40;

		warpPortal = {
			friend: source.friend,
			href: source.href,
			host: source.host,
			accent: source.accent,
			originX: ox,
			originY: oy,
			maxRadius,
			phase: "returning",
			statusText: `已从 ${source.friend.title} 返航 · 欢迎回到茶馆`,
			probeDone: true,
		};

		// Hand off from the synchronous <head> / 0ms SSR return veil once the Svelte overlay paints
		requestAnimationFrame(() => {
			document.documentElement.removeAttribute("data-tea-warp-returning");
			document.getElementById("tea-warp-return-veil")?.remove();
		});

		// Stage 1: Hold parked outer streaks briefly once page is ready, then trigger inward converge
		const convergeTimer = window.setTimeout(() => {
			if (warpPortal && warpPortal.phase === "returning") {
				warpPortal = { ...warpPortal, phase: "returning-converge" };
			}
		}, 280);

		// Stage 2: After streaks finish converging into center, contract overlay straight into the card's visit button
		const closeTimer = window.setTimeout(() => {
			if (
				warpPortal &&
				(warpPortal.phase === "returning" ||
					warpPortal.phase === "returning-converge")
			) {
				const liveArrow = resolveVisibleVisitArrowCenter();
				const targetX = liveArrow ? liveArrow.x : warpPortal.originX;
				const targetY = liveArrow ? liveArrow.y : warpPortal.originY;
				const curVw = window.innerWidth || vw;
				const curVh = window.innerHeight || vh;
				const curMaxR =
					Math.hypot(
						Math.max(targetX, curVw - targetX),
						Math.max(targetY, curVh - targetY),
					) + 40;
				warpPortal = {
					...warpPortal,
					originX: targetX,
					originY: targetY,
					maxRadius: curMaxR,
					phase: "returning-close",
				};
			}
		}, 980);
		const doneTimer = window.setTimeout(() => {
			if (
				warpPortal &&
				(warpPortal.phase === "returning" ||
					warpPortal.phase === "returning-converge" ||
					warpPortal.phase === "returning-close")
			) {
				warpPortal = null;
			}
		}, 1620);
		warpTimers.push(convergeTimer, closeTimer, doneTimer);
	}

	function launchWarp() {
		if (!warpPortal || warpPortal.phase === "warping" || warpPortal.phase === "canceling") {
			return;
		}
		clearWarpPending();
		const targetHref = warpPortal.href;
		saveWarpReturnPayload(warpPortal);
		warpPortal = {
			...warpPortal,
			phase: "warping",
			statusText: "航道就绪 · 正在跃迁…",
		};
		const navTimer = window.setTimeout(() => {
			window.location.href = targetHref;
		}, 430);
		warpTimers.push(navTimer);
	}

	function cancelWarp() {
		if (!warpPortal || warpPortal.phase === "canceling") return;
		clearWarpPending();
		warpPortal = {
			...warpPortal,
			phase: "canceling",
		};
		const closeTimer = window.setTimeout(() => {
			warpPortal = null;
		}, 290);
		warpTimers.push(closeTimer);
	}

	function handleVisitClick(event: MouseEvent, friend: StarFriend) {
		if (
			event.defaultPrevented ||
			event.button !== 0 ||
			event.ctrlKey ||
			event.metaKey ||
			event.shiftKey ||
			event.altKey ||
			prefersReducedMotion
		) {
			return;
		}

		event.preventDefault();
		event.stopPropagation();

		clearWarpPending();

		const href = resolveHref(friend.siteurl);
		const host = formatHost(friend.siteurl);
		const targetEl = event.currentTarget as HTMLElement | null;
		const rect = targetEl?.getBoundingClientRect();
		const vw = window.innerWidth || 1280;
		const vh = window.innerHeight || 720;
		const originX = rect ? rect.left + rect.width / 2 : event.clientX || vw / 2;
		const originY = rect ? rect.top + rect.height / 2 : event.clientY || vh / 2;
		const maxRadius =
			Math.hypot(
				Math.max(originX, vw - originX),
				Math.max(originY, vh - originY),
			) + 40;

		warpPortal = {
			friend,
			href,
			host,
			accent: pickedAccent.main,
			originX,
			originY,
			maxRadius,
			phase: "expanding",
			statusText: "正在建立星际连接…",
			probeDone: false,
		};

		// Trigger circle clip-path bloom on the next paint frame
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				if (warpPortal && warpPortal.phase === "expanding") {
					warpPortal = { ...warpPortal, phase: "warming" };
				}
			});
		});

		// Ensure DNS + TCP/TLS + Speculation prefetch are warmed immediately
		prewarmExternalUrl(href, { force: true });

		let minHoldDone = false;
		let probeSettled = false;

		const maybeLaunch = () => {
			if (!warpPortal || warpPortal.phase === "canceling" || warpPortal.phase === "warping") {
				return;
			}
			if (minHoldDone && probeSettled) {
				launchWarp();
			}
		};

		// Minimum hold so the color bloom & transition screen never flashes abruptly
		const minTimer = window.setTimeout(() => {
			minHoldDone = true;
			if (warpPortal && !probeSettled) {
				warpPortal = {
					...warpPortal,
					statusText: "网络稍慢，正在预热连接…",
				};
			}
			maybeLaunch();
		}, 620);
		warpTimers.push(minTimer);

		// Maximum wait ceiling so slow/unreachable hosts never stall the user
		const maxTimer = window.setTimeout(() => {
			probeSettled = true;
			minHoldDone = true;
			maybeLaunch();
		}, 2150);
		warpTimers.push(maxTimer);

		// Lightweight cross-origin connectivity probe (no-cors)
		const controller = new AbortController();
		warpAbort = controller;
		const probeTimeout = window.setTimeout(() => controller.abort(), 1950);
		warpTimers.push(probeTimeout);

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
				if (warpPortal && warpPortal.phase === "warming") {
					warpPortal = {
						...warpPortal,
						probeDone: true,
						statusText: "连接就绪 · 准备起飞",
					};
				}
				maybeLaunch();
			});
	}

	function handleKeydown(e: KeyboardEvent) {
		if (warpPortal && e.key === "Escape") {
			e.preventDefault();
			cancelWarp();
			return;
		}
		if (applyPhase !== "idle" && e.key === "Escape") {
			e.preventDefault();
			closeApplyModal();
			return;
		}
		if (pickedIndex === null) return;
		if (e.key === "Escape") {
			e.preventDefault();
			releaseCard();
		}
	}

	let entranceSettled = false;
	let entranceTimerId: number | null = null;
	let isThemeTransitioning = false;
	let themeTransitionTimerId: number | null = null;

	function endThemeTransitionPause() {
		if (themeTransitionTimerId !== null) {
			window.clearTimeout(themeTransitionTimerId);
			themeTransitionTimerId = null;
		}
		if (isThemeTransitioning) {
			isThemeTransitioning = false;
			resumeLoop();
		}
	}

	function settleEntranceNow() {
		if (entranceSettled) return;
		entranceSettled = true;
		if (entranceTimerId !== null) {
			window.clearTimeout(entranceTimerId);
			entranceTimerId = null;
		}
		resumeLoop();
	}

	function resumeLoop() {
		if (rafId !== 0 || typeof requestAnimationFrame !== "function") return;
		if (isThemeTransitioning) return;
		if (!entranceSettled && tntPhase === "idle" && pickedIndex === null && !warpPortal) {
			return;
		}
		if (!isDocumentVisible || (!isStageVisible && tntPhase === "idle" && pickedIndex === null)) {
			return;
		}
		lastTs = 0;
		rafId = requestAnimationFrame(tick);
	}

	function syncFxCanvasSize() {
		if (typeof window === "undefined" || !fxCanvasEl) return;
		const vw = Math.max(320, Math.round(document.documentElement.clientWidth || window.innerWidth));
		const vh = Math.max(480, Math.round(window.innerHeight || document.documentElement.clientHeight));
		const fxDpr = isMobile ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
		const targetW = Math.round(vw * fxDpr);
		const targetH = Math.round(vh * fxDpr);
		fxW = vw;
		fxH = vh;
		if (fxCanvasEl.width !== targetW || fxCanvasEl.height !== targetH) {
			fxCanvasEl.width = targetW;
			fxCanvasEl.height = targetH;
			fxCtx = fxCanvasEl.getContext("2d");
			if (fxCtx) fxCtx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
		} else if (!fxCtx) {
			fxCtx = fxCanvasEl.getContext("2d");
			if (fxCtx) fxCtx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
		}
	}

	function syncSize() {
		if (!canvasEl) return;
		const measureEl = bgViewportEl || stageEl;
		if (!measureEl) return;

		isMobile =
			typeof window !== "undefined" &&
			(window.innerWidth <= 768 || window.matchMedia("(pointer: coarse)").matches);

		const rect = measureEl.getBoundingClientRect();
		const maxViewportH =
			typeof window !== "undefined" ? Math.max(520, Math.round(window.innerHeight)) : 900;
		const nextW = Math.max(320, Math.round(rect.width));
		// Clamp starfield height to viewport so tall mobile grid views NEVER allocate 4000-9000px canvases!
		const nextH = Math.min(maxViewportH, Math.max(520, Math.round(rect.height)));

		const sizeChanged = nextW !== stageW || nextH !== stageH || !starCtx;
		stageW = nextW;
		stageH = nextH;

		if (sizeChanged) {
			const starDpr = isMobile
				? Math.min(1.5, window.devicePixelRatio || 1)
				: Math.min(2, window.devicePixelRatio || 1);
			canvasEl.width = Math.round(stageW * starDpr);
			canvasEl.height = Math.round(stageH * starDpr);
			starCtx = canvasEl.getContext("2d");
			if (starCtx) starCtx.setTransform(starDpr, 0, 0, starDpr, 0, 0);
			initStars(stageW, stageH);
		}

		// Allocate TNT fxCanvas lazily only when effects are active to keep page entry GPU-light
		if (tntPhase !== "idle" || fxHasContent) {
			syncFxCanvasSize();
		}

		if (driftStates.length === 0) {
			initDriftStates(stageW, stageH);
		}
		updatePickedDimensions();
		if (pickedIndex !== null && pickupPhase === "open") {
			const vc = getViewportCenter();
			openCenterX = vc.cx;
			openCenterY = vc.cy;
			cardPosX = openCenterX;
			cardPosY = openCenterY;
			cardScale = 1;
		}
		// Render a single crisp static frame immediately for zero-jank View Transition snapshot
		if (starCtx && !entranceSettled) {
			drawStarfield(starCtx, performance.now() / 1000, 0);
		}
		if (viewMode === "cosmos") {
			void svelteTick().then(() => applyDriftCardTransforms());
		}
	}

	onMount(() => {
		dnsPrefetchOrigins(friends.map((f) => resolveHref(f.siteurl)));

		const syncTheme = () => {
			const nextDark = document.documentElement.classList.contains("dark");
			if (nextDark !== isDarkTheme) {
				isDarkTheme = nextDark;
				if (starCtx) {
					drawStarfield(starCtx, performance.now() / 1000, 0);
				}
			}
			// Pause 60fps rAF during the 460ms circular theme clip-path transition so GPU runs at full refresh rate
			if (document.documentElement.hasAttribute("data-tea-theme-transition")) {
				isThemeTransitioning = true;
				if (rafId !== 0) {
					cancelAnimationFrame(rafId);
					rafId = 0;
				}
				if (themeTransitionTimerId !== null) {
					window.clearTimeout(themeTransitionTimerId);
				}
				themeTransitionTimerId = window.setTimeout(endThemeTransitionPause, 760);
			}
		};
		isDarkTheme = document.documentElement.classList.contains("dark");
		const themeObserver = new MutationObserver(syncTheme);
		themeObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["class"],
		});
		// Sync synchronously inside Layout's startViewTransition commit() BEFORE browser captures the new-theme snapshot
		window.addEventListener("tea:theme-change", syncTheme);
		window.addEventListener("tea:theme-transition-end", endThemeTransitionPause);

		const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
		prefersReducedMotion = mql.matches;
		const onMql = () => (prefersReducedMotion = mql.matches);
		mql.addEventListener("change", onMql);

		syncSize();
		const ro = new ResizeObserver(() => syncSize());
		// Observe only the viewport-clamped background box (not the grid-stretched section!)
		if (bgViewportEl) {
			ro.observe(bgViewportEl);
		} else if (stageEl) {
			ro.observe(stageEl);
		}

		const io =
			typeof IntersectionObserver !== "undefined" && stageEl
				? new IntersectionObserver(
						(entries) => {
							isStageVisible = entries[0]?.isIntersecting ?? true;
							if (isStageVisible) resumeLoop();
						},
						{ threshold: 0.01 },
					)
				: null;
		if (io && stageEl) io.observe(stageEl);

		const onVisibilityChange = () => {
			isDocumentVisible = !document.hidden;
			if (isDocumentVisible) resumeLoop();
		};
		const onWindowResize = () => {
			if (tntPhase !== "idle" || fxHasContent) {
				syncFxCanvasSize();
			}
		};

		const onPageShow = (event: PageTransitionEvent) => {
			if (warpPortal && warpPortal.phase === "warping") {
				consumeWarpReturnPayload();
				playWarpReturn({
					friend: warpPortal.friend,
					href: warpPortal.href,
					host: warpPortal.host,
					accent: warpPortal.accent,
					originX: warpPortal.originX,
					originY: warpPortal.originY,
				});
				return;
			}
			if (event.persisted && warpPortal) {
				clearWarpPending();
				warpPortal = null;
			}
		};

		// Handle non-bfcache back navigation from an external friend site
		const navEntry = performance.getEntriesByType(
			"navigation",
		)[0] as PerformanceNavigationTiming | undefined;
		const pendingReturn = consumeWarpReturnPayload();
		if (pendingReturn && navEntry?.type === "back_forward") {
			const targetHref = resolveHref(pendingReturn.siteurl);
			const matchedIdx = friends.findIndex(
				(f) => resolveHref(f.siteurl) === targetHref,
			);
			if (matchedIdx >= 0) {
				openCardInstantly(matchedIdx);
			}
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
			});
		}

		document.addEventListener("visibilitychange", onVisibilityChange);
		window.addEventListener("resize", onWindowResize, { passive: true });
		window.addEventListener("keydown", handleKeydown);
		window.addEventListener("pageshow", onPageShow);

		// Keep the initial View Transition scale-in purely GPU-composited on a static frame,
		// then seamlessly ignite the 60fps physics & starfield loop right as the transition finishes.
		if (warpPortal || prefersReducedMotion) {
			settleEntranceNow();
		} else {
			entranceTimerId = window.setTimeout(() => {
				settleEntranceNow();
			}, 300);
		}

		return () => {
			if (entranceTimerId !== null) {
				window.clearTimeout(entranceTimerId);
				entranceTimerId = null;
			}
			if (themeTransitionTimerId !== null) {
				window.clearTimeout(themeTransitionTimerId);
				themeTransitionTimerId = null;
			}
			themeObserver.disconnect();
			window.removeEventListener("tea:theme-change", syncTheme);
			window.removeEventListener("tea:theme-transition-end", endThemeTransitionPause);
			mql.removeEventListener("change", onMql);
			ro.disconnect();
			io?.disconnect();
			document.removeEventListener("visibilitychange", onVisibilityChange);
			window.removeEventListener("resize", onWindowResize);
			window.removeEventListener("keydown", handleKeydown);
			window.removeEventListener("pageshow", onPageShow);
			cancelAnimationFrame(rafId);
			rafId = 0;
		};
	});

	onDestroy(() => {
		clearWarpPending();
		if (applyTimerId !== null) {
			window.clearTimeout(applyTimerId);
			applyTimerId = null;
		}
		if (typeof document !== "undefined" && applyPhase !== "idle") {
			unlockBodyScroll();
		}
		cancelGatherAnims();
		cancelSpritePrebuild();
		stopActiveFuseAudio();
		if (tntAudioCtx) {
			void tntAudioCtx.close();
			tntAudioCtx = null;
		}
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
	<!-- Viewport-Clamped Sticky Starry Backdrop (Prevents 4000px+ Canvas Allocation in Mobile Grid Mode!) -->
	<div class="pointer-events-none absolute inset-0 overflow-x-clip">
		<div
			bind:this={bgViewportEl}
			class="sticky top-0 w-full h-[100dvh] max-h-full overflow-hidden"
		>
			<!-- Atmospheric Multi-Hue Nebula Backdrop (Parallaxes with Camera & Zoom!) -->
			<div
				aria-hidden="true"
				class="star-nebula pointer-events-none absolute"
				style="transform: translate3d({nebulaShiftX1.toFixed(1)}px, {nebulaShiftY1.toFixed(1)}px, 0) scale({nebulaScale.toFixed(3)});"
			></div>
			{#if !isMobile}
				<div
					aria-hidden="true"
					class="star-nebula-deep pointer-events-none absolute"
					style="transform: translate3d({nebulaShiftX2.toFixed(1)}px, {nebulaShiftY2.toFixed(1)}px, 0) scale({nebulaScale.toFixed(3)});"
				></div>
			{/if}

			<!-- High-DPI Animated Twinkling Starfield Canvas -->
			<canvas
				bind:this={canvasEl}
				aria-hidden="true"
				class="pointer-events-none absolute inset-0 w-full h-full"
			></canvas>
		</div>
	</div>

	<!-- Top Floating HUD -->
	<header class="relative z-20 tea-shell pt-5 pb-3 flex flex-wrap items-start justify-between gap-4 pointer-events-none">
		<div class="pointer-events-auto space-y-2 max-w-xl">
			<h1 class="star-hud-title text-xl sm:text-2xl font-bold tracking-tight">
				{title}
			</h1>
			{#if description}
				<p class="star-hud-desc text-xs sm:text-[0.82rem]">
					{description}
				</p>
			{/if}

			{#if allTags.length > 0}
				<div class="flex flex-wrap items-center gap-1.5 pt-0.5">
					<button
						type="button"
						on:click={() => selectTag("all")}
						class="star-hud-pill"
						class:is-active={selectedTag === "all"}
					>
						全部
					</button>
					{#each allTags as tag}
						<button
							type="button"
							on:click={() => selectTag(tag)}
							class="star-hud-pill"
							class:is-active={selectedTag === tag}
						>
							{tag}
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<!-- Top-Right Action Controls -->
		<div class="pointer-events-auto flex flex-wrap items-center gap-2">
			{#if viewMode === "cosmos"}
				<button
					type="button"
					on:click={() => (paused = !paused)}
					class="star-hud-btn"
					aria-pressed={paused}
				>
					{#if paused}
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
							<path d="M8 5v14l11-7z" />
						</svg>
						<span>继续漂流</span>
					{:else}
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
							<path d="M6 5h4v14H6zM14 5h4v14h-4z" />
						</svg>
						<span>暂停</span>
					{/if}
				</button>
			{/if}

			<button
				type="button"
				on:click={toggleViewMode}
				disabled={tntPhase === "priming" || isGathering}
				class="star-hud-btn"
				title={viewMode === "cosmos" ? "切换为总览视图" : "返回星空漂流"}
			>
				{#if viewMode === "cosmos"}
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<rect x="3" y="3" width="7" height="7" rx="1.5" />
						<rect x="14" y="3" width="7" height="7" rx="1.5" />
						<rect x="3" y="14" width="7" height="7" rx="1.5" />
						<rect x="14" y="14" width="7" height="7" rx="1.5" />
					</svg>
					<span>星图总览</span>
				{:else}
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M12 3l2.2 5.3L20 10l-4.5 3.6L17 19.5 12 16.3 7 19.5l1.5-5.9L4 10l5.8-1.7L12 3z" />
					</svg>
					<span>星空漂流</span>
				{/if}
			</button>

			{#if hasApplySection}
				<button
					type="button"
					bind:this={applyBtnEl}
					on:click={openApplyModal}
					class="star-hud-btn star-hud-btn-accent"
					class:invisible={applyPhase !== "idle"}
					class:pointer-events-none={applyPhase !== "idle"}
				>
					<span>申请友链</span>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M12 5v14M5 12h14" />
					</svg>
				</button>
			{/if}
		</div>
	</header>

	<!-- Main Interactive Field: 2D Free-Roaming + Zoomable Irregular Starry Cosmos -->
	{#if viewMode === "cosmos"}
		<!-- svelte-ignore a11y-no-static-element-interactions -->
		<div
			bind:this={skyLayerEl}
			data-cosmos-sky
			data-zoom={camZoom.toFixed(3)}
			use:nonPassiveWheel={handleSkyWheel}
			on:pointerdown={handleSkyPointerDown}
			on:pointermove={handleSkyPointerMove}
			on:pointerup={handleSkyPointerUp}
			on:pointercancel={handleSkyPointerUp}
			class="star-sky-layer absolute inset-0 z-10 overflow-hidden"
			class:is-panning={isPanningSky}
		>
			{#each friends as friend, idx}
				{@const d = driftStates[idx]}
				{#if d}
					<button
						bind:this={driftCardEls[idx]}
						type="button"
						data-drift-card={idx}
						on:mouseenter={() => {
							if (!isPanningSky && !isPinching) {
								hoveredIndex = idx;
								bringCardToFront(idx);
							}
						}}
						on:mouseleave={() => {
							if (hoveredIndex === idx) hoveredIndex = null;
						}}
						on:click={(e) => handleDriftCardClick(idx, e.currentTarget)}
						style="
							width: {driftBoxW}px;
							height: {driftBoxH}px;
							font-size: {(driftBoxW / 25).toFixed(3)}px;
							z-index: {d.zOrder};
							--card-accent: {d.accent};
							--card-accent-soft: {d.accentSoft};
						"
						class="star-drift-card star-card-surface group text-left"
						aria-label={`拾起 ${friend.title} 的星际名片`}
					>
						<div class="star-3d-grid-bg" aria-hidden="true"></div>
						<span class="star-corner tl" aria-hidden="true"></span>
						<span class="star-corner tr" aria-hidden="true"></span>
						<span class="star-corner bl" aria-hidden="true"></span>

						<!-- Clean Minimalist Business Card Front (em-scaled 340x168 crisp native layer) -->
						<div class="star-card-body">
							<div class="star-card-avatar">
								<img
									src={friend.imgurl}
									alt={friend.title}
									loading="lazy"
									decoding="async"
									draggable="false"
									class="w-full h-full object-cover pointer-events-none"
								/>
							</div>
							<div class="min-w-0 flex-1">
								<div
									class="star-card-title line-clamp-2"
									style="font-size: {getTitleFontEm(friend.title)}em;"
								>
									{friend.title}
								</div>
							</div>
						</div>

						<div class="star-card-footer">
							<div class="min-w-0 flex-1">
								<div class="star-card-url-label">站点地址</div>
								<div class="star-card-url truncate">
									{formatHost(friend.siteurl)}
								</div>
							</div>
							{#if friend.tags && friend.tags.length > 0}
								<div class="star-card-tags star-card-tags-end">
									{#each friend.tags as tag}
										<span class="star-card-tag">{tag}</span>
									{/each}
								</div>
							{/if}
						</div>
					</button>
				{/if}
			{/each}
		</div>
	{:else}
		<div
			class="relative z-10 tea-shell py-4 flex-1"
			class:overflow-y-auto={!isGathering}
			class:overflow-visible={isGathering}
		>
			<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pb-10">
				{#each filteredIndices as idx (idx)}
					{@const friend = friends[idx]}
					{@const acc = getFriendAccent(friend, idx)}
					<button
						type="button"
						data-grid-card={idx}
						animate:flip={{ duration: isGathering ? 0 : 380, easing: cubicOut }}
						in:scale={{ start: 0.9, opacity: 0, duration: isGathering ? 0 : 280, easing: cubicOut }}
						on:click={(e) => pickUpCard(idx, e.currentTarget)}
						style="
							--card-accent: {acc.main};
							--card-accent-soft: {acc.soft};
							visibility: {pickedIndex === idx ? 'hidden' : 'visible'};
						"
						class="star-grid-slot group text-left"
						aria-label={`拾起 ${friend.title} 的星际名片`}
					>
						<div class="star-grid-card star-card-surface">
							<div class="star-3d-grid-bg" aria-hidden="true"></div>
							<span class="star-corner tl" aria-hidden="true"></span>
							<span class="star-corner tr" aria-hidden="true"></span>
							<span class="star-corner bl" aria-hidden="true"></span>

							<div class="star-card-body">
								<div class="star-card-avatar">
									<img
										src={friend.imgurl}
										alt={friend.title}
										loading="lazy"
										decoding="async"
										draggable="false"
										class="w-full h-full object-cover pointer-events-none"
									/>
								</div>
								<div class="min-w-0 flex-1">
									<div
										class="star-card-title line-clamp-2"
										style="font-size: {getTitleFontEm(friend.title)}em;"
									>
										{friend.title}
									</div>
								</div>
							</div>

							<div class="star-card-footer">
								<div class="min-w-0 flex-1">
									<div class="star-card-url-label">站点地址</div>
									<div class="star-card-url truncate">
										{formatHost(friend.siteurl)}
									</div>
								</div>
								{#if friend.tags && friend.tags.length > 0}
									<div class="star-card-tags star-card-tags-end">
										{#each friend.tags as tag}
											<span class="star-card-tag">{tag}</span>
										{/each}
									</div>
								{/if}
							</div>
						</div>
					</button>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Bottom-Right Minimal Zoom Control -->
	{#if viewMode === "cosmos"}
		<div class="relative z-20 tea-shell pb-5 pt-2 flex justify-end pointer-events-none">
			<div class="star-zoom-dock pointer-events-auto" role="group" aria-label="缩放控制">
				<button
					type="button"
					on:click={() => stepZoom(1 / 1.25)}
					disabled={camZoom <= MIN_ZOOM + 0.01}
					class="star-zoom-btn"
					aria-label="缩小"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
						<path d="M5 12h14" />
					</svg>
				</button>
				<button
					type="button"
					on:click={resetZoom}
					data-zoom-reset
					class="star-zoom-value"
					aria-label="重置缩放"
				>
					{zoomPercent}%
				</button>
				<button
					type="button"
					on:click={() => stepZoom(1.25)}
					disabled={camZoom >= MAX_ZOOM - 0.01}
					class="star-zoom-btn"
					aria-label="放大"
				>
					<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
						<path d="M12 5v14M5 12h14" />
					</svg>
				</button>
			</div>
		</div>
	{/if}

	<!-- Minecraft 3D Pixel TNT Priming Block (Fixed Viewport Overlay -> Always Centered on Mobile!) -->
	{#if tntPhase === "priming"}
		<div class="mc-tnt-stage pointer-events-none fixed inset-0 z-[85] flex items-center justify-center">
			<div
				aria-hidden="true"
				class="mc-tnt-shadow"
				style="opacity: {tntShadowOpacity.toFixed(3)}; transform: translate3d(0, 74px, 0) scale({tntShadowScale.toFixed(3)});"
			></div>
			<div
				class="mc-tnt-cube"
				class:is-tnt-flash={tntFlashWhite}
				style="transform: translate3d({(tntPosX + tntJitterX).toFixed(1)}px, {(tntPosY + tntJitterY).toFixed(1)}px, 0) scale3d({tntScale.toFixed(3)}, {tntScale.toFixed(3)}, {tntScale.toFixed(3)}) rotateX({tntRotX.toFixed(1)}deg) rotateY({tntRotY.toFixed(1)}deg) rotateZ({tntRotZ.toFixed(1)}deg);"
			>
				{#each ["front", "back", "left", "right"] as side}
					<div class={`mc-tnt-face mc-tnt-${side}`}>
						<svg class="w-full h-full block" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
							<!-- Vanilla tnt_side: 4 vertical 4px-wide cylindrical red dynamite sticks -->
							{#each [0, 4, 8, 12] as sx}
								<rect x={sx} y="0" width="1" height="16" fill="#9c1b13" />
								<rect x={sx + 1} y="0" width="1" height="16" fill="#db3326" />
								<rect x={sx + 2} y="0" width="1" height="16" fill="#ec4b38" />
								<rect x={sx + 3} y="0" width="1" height="16" fill="#b82319" />
							{/each}
							<rect x="0" y="0" width="16" height="1" fill="#7d140e" fill-opacity="0.55" />
							<rect x="0" y="15" width="16" height="1" fill="#630f0a" fill-opacity="0.65" />
							<!-- Off-white paper wrapper band with subtle stick-seam shading -->
							<rect x="0" y="5" width="16" height="6" fill="#f2efe8" />
							{#each [0, 4, 8, 12] as sx}
								<rect x={sx} y="5" width="1" height="6" fill="#ddd7cc" />
							{/each}
							<rect x="0" y="5" width="16" height="1" fill="#d6d0c4" />
							<rect x="0" y="10" width="16" height="1" fill="#ccc5b8" />
							<!-- Pixelated "TNT" lettering -->
							<rect x="2" y="6" width="3" height="1" fill="#18181c" />
							<rect x="3" y="7" width="1" height="3" fill="#18181c" />
							<rect x="6" y="6" width="1" height="4" fill="#18181c" />
							<rect x="7" y="7" width="1" height="1" fill="#18181c" />
							<rect x="8" y="8" width="1" height="1" fill="#18181c" />
							<rect x="9" y="6" width="1" height="4" fill="#18181c" />
							<rect x="11" y="6" width="3" height="1" fill="#18181c" />
							<rect x="12" y="7" width="1" height="3" fill="#18181c" />
						</svg>
					</div>
				{/each}
				<div class="mc-tnt-face mc-tnt-top">
					<svg class="w-full h-full block" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
						<!-- Vanilla tnt_top: 12 perimeter 4x4 dynamite stick tops + 8x8 dark center fuse pit -->
						<rect width="16" height="16" fill="#82150e" />
						{#each [0, 4, 8, 12] as sy}
							{#each [0, 4, 8, 12] as sx}
								{#if sx === 0 || sx === 12 || sy === 0 || sy === 12}
									<rect x={sx} y={sy} width="4" height="4" fill="#921810" />
									<rect x={sx + 1} y={sy} width="2" height="4" fill="#c9291d" />
									<rect x={sx} y={sy + 1} width="4" height="2" fill="#c9291d" />
									<rect x={sx + 1} y={sy + 1} width="2" height="2" fill="#e64534" />
									<rect x={sx + 2} y={sy + 2} width="1" height="1" fill="#b02016" />
									<rect x={sx + 1} y={sy + 1} width="1" height="1" fill="#f26652" />
								{/if}
							{/each}
						{/each}
						<!-- Central 8x8 recessed dark gunpowder & tangled fuse cavity -->
						<rect x="4" y="4" width="8" height="8" fill="#1c191e" />
						<rect x="5" y="5" width="6" height="6" fill="#2b282e" />
						<rect x="6" y="6" width="4" height="4" fill="#161418" />
						<!-- Pixelated coiled gray/white fuses converging into the center -->
						<rect x="5" y="5" width="2" height="1" fill="#706c68" />
						<rect x="9" y="5" width="2" height="1" fill="#9a958d" />
						<rect x="5" y="10" width="2" height="1" fill="#8e8982" />
						<rect x="10" y="9" width="1" height="2" fill="#6e6a66" />
						<rect x="6" y="6" width="2" height="1" fill="#b9b4aa" />
						<rect x="8" y="7" width="2" height="1" fill="#d8d3c8" />
						<rect x="6" y="8" width="2" height="1" fill="#cfc9be" />
						<rect x="7" y="7" width="2" height="2" fill="#ede8dd" />
						<rect x="7" y="9" width="2" height="1" fill="#9c9790" />
					</svg>
				</div>
				<div class="mc-tnt-face mc-tnt-bottom">
					<svg class="w-full h-full block" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
						<!-- Vanilla tnt_bottom: complete 4x4 grid of all 16 bundled red dynamite stick bottoms -->
						<rect width="16" height="16" fill="#75120c" />
						{#each [0, 4, 8, 12] as sy}
							{#each [0, 4, 8, 12] as sx}
								<rect x={sx} y={sy} width="4" height="4" fill="#87160f" />
								<rect x={sx + 1} y={sy} width="2" height="4" fill="#bf251a" />
								<rect x={sx} y={sy + 1} width="4" height="2" fill="#bf251a" />
								<rect x={sx + 1} y={sy + 1} width="2" height="2" fill="#d93829" />
								<rect x={sx + 2} y={sy + 2} width="1" height="1" fill="#9c1b13" />
							{/each}
						{/each}
					</svg>
				</div>
			</div>
		</div>
	{/if}

	<!-- Explosion Flash + Pixel Smoke / Debris Fixed Viewport Overlay Canvas -->
	{#if blastFlashAlpha > 0.005}
		<div
			aria-hidden="true"
			class="mc-blast-flash pointer-events-none fixed inset-0 z-[84]"
			style="opacity: {blastFlashAlpha.toFixed(3)};"
		></div>
	{/if}
	<canvas
		bind:this={fxCanvasEl}
		aria-hidden="true"
		class="pointer-events-none fixed inset-0 z-[86] w-full h-full"
		class:hidden={tntPhase === "idle" && !fxHasContent}
	></canvas>

	<!-- ====================================================================== -->
	<!-- Picked-Up Pure 3D Business Card (>50% Screen Size, HD 820x494 Layout)  -->
	<!-- ====================================================================== -->
	{#if pickedIndex !== null && pickedFriend}
		<!-- svelte-ignore a11y-click-events-have-key-events -->
		<!-- svelte-ignore a11y-no-static-element-interactions -->
		<div
			bind:this={backdropEl}
			on:click={releaseCard}
			on:pointermove={handleBackdropPointerMove}
			class="fixed inset-0 z-[90]"
		>
			<!-- Constant-radius blur veil animated purely via GPU opacity -> locked 60/120fps! -->
			<div
				aria-hidden="true"
				style="opacity: {backdropAlpha.toFixed(3)};"
				class="star-backdrop-veil pointer-events-none absolute inset-0"
			></div>
			<!-- Native-resolution FLIP Flight Container: pure integer translate at scale=1 when open (zero blur!) -->
			<div
				data-3d-flight
				style="
					width: {pickedCardW}px;
					height: {pickedCardH}px;
					font-size: {(pickedCardW / 25).toFixed(3)}px;
					perspective: {isCardRestingFlat ? 'none' : `${Math.round(pickedCardW * 2.65)}px`};
					transform: {isCardRestingFlat
						? `translate3d(${Math.round(cardPosX - pickedCardW / 2)}px, ${Math.round(cardPosY - pickedCardH / 2)}px, 0)`
						: `translate3d(${(cardPosX - pickedCardW / 2).toFixed(2)}px, ${(cardPosY - pickedCardH / 2).toFixed(2)}px, 0) scale(${cardScale.toFixed(4)}) rotate(${cardRotZ.toFixed(2)}deg)`};
					opacity: {cardOpacity.toFixed(3)};
				"
				class="star-3d-flight"
			>
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<div
					role="dialog"
					aria-modal="true"
					tabindex="-1"
					aria-label={`${pickedFriend.title} 3D 名片`}
					data-3d-card
					data-pickup-phase={pickupPhase}
					data-rot-y={rotY.toFixed(1)}
					data-vel-y={velY.toFixed(0)}
					on:click|stopPropagation
					on:pointerdown={handleCardPointerDown}
					on:pointermove={handleCardPointerMove}
					on:pointerup={handleCardPointerUp}
					on:pointercancel={handleCardPointerUp}
					style="
						transform: {isCardRestingFlat
							? isBackFacing
								? 'rotateY(180deg)'
								: 'none'
							: `translateZ(-4.5px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`};
						--card-accent: {pickedAccent.main};
						--card-accent-soft: {pickedAccent.soft};
						--glare-x: {glareX.toFixed(2)}%;
						--glare-y: {glareY.toFixed(2)}%;
						--glare-start: {closeStartGlare.toFixed(3)};
						--glare-in-duration: {ENTER_DURATION}s;
						--glare-out-duration: {closeDuration}s;
					"
					class="star-3d-card"
					class:is-dragging={isDragging}
					class:is-resting-flat={isCardRestingFlat}
				>
					<!-- Solid Moire-Free 3D Card Slab Thickness Slices (0.5px borderless ramp; 5-slice on mobile) -->
					{#each thicknessSlices as slice}
						<div
							aria-hidden="true"
							class="star-3d-slice"
							class:is-mid={slice.tone === "mid"}
							class:is-glow={slice.tone === "glow"}
							class:is-core={slice.tone === "core"}
							style="transform: translateZ({slice.z}px);"
						></div>
					{/each}

					<!-- FRONT FACE: Clean Basic Identity (Pixel-Identical to Drifting Card) -->
					<div
						class="star-3d-face star-card-surface star-3d-front"
						class:pointer-events-none={isBackFacing}
						aria-hidden={isBackFacing}
					>
						<div
							class="star-3d-glare"
							class:is-glare-entering={pickupPhase === "entering"}
							class:is-glare-closing={pickupPhase === "closing"}
							aria-hidden="true"
						></div>
						<div class="star-3d-grid-bg" aria-hidden="true"></div>

						<span class="star-corner tl" aria-hidden="true"></span>
						<span class="star-corner tr" aria-hidden="true"></span>
						<span class="star-corner bl" aria-hidden="true"></span>

						<div class="star-card-body">
							<div class="star-card-avatar">
								<img
									src={pickedFriend.imgurl}
									alt={pickedFriend.title}
									draggable="false"
									class="w-full h-full object-cover pointer-events-none"
								/>
							</div>
							<div class="min-w-0 flex-1">
								<h2
									class="star-card-title line-clamp-2"
									style="font-size: {getTitleFontEm(pickedFriend.title)}em;"
								>
									{pickedFriend.title}
								</h2>
							</div>
						</div>

						<div class="star-card-footer">
							<div class="min-w-0 flex-1">
								<div class="star-card-url-label">站点地址</div>
								<div class="star-card-url truncate">
									{formatHost(pickedFriend.siteurl)}
								</div>
							</div>

							<div class="star-footer-right">
								{#if pickedFriend.tags && pickedFriend.tags.length > 0}
									<div
										class="star-card-tags star-card-tags-end star-picked-tags"
										class:is-tags-entering={pickupPhase === "entering"}
										class:is-tags-closing={pickupPhase === "closing"}
									>
										{#each pickedFriend.tags as tag}
											<span class="star-card-tag">{tag}</span>
										{/each}
									</div>
								{/if}

								<a
									href={resolveHref(pickedFriend.siteurl)}
									target="_blank"
									rel="noopener noreferrer"
									aria-label={`访问 ${pickedFriend.title}`}
									title={`访问 ${pickedFriend.title}`}
									data-visit-arrow
									class="star-visit-arrow group/arrow"
									class:is-arrow-entering={pickupPhase === "entering"}
									class:is-arrow-closing={pickupPhase === "closing"}
									on:click={(e) => pickedFriend && handleVisitClick(e, pickedFriend)}
								>
									<svg
										class="star-visit-arrow-icon transition-transform duration-200 group-hover/arrow:translate-x-0.5 group-hover/arrow:-translate-y-0.5"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2.3"
										stroke-linecap="round"
										stroke-linejoin="round"
									>
										<path d="M7 17L17 7M9 7h8v8" />
									</svg>
								</a>
							</div>
						</div>
					</div>

					<!-- BACK FACE: Friend Description Showcase -->
					<div
						class="star-3d-face star-card-surface star-3d-back"
						class:pointer-events-none={!isBackFacing}
						aria-hidden={!isBackFacing}
					>
						<div
							class="star-3d-glare"
							class:is-glare-entering={pickupPhase === "entering"}
							class:is-glare-closing={pickupPhase === "closing"}
							aria-hidden="true"
						></div>
						<div class="star-3d-grid-bg" aria-hidden="true"></div>

						<svg
							aria-hidden="true"
							class="star-back-orbit pointer-events-none"
							viewBox="0 0 200 200"
							fill="none"
							stroke="currentColor"
						>
							<circle cx="100" cy="100" r="82" stroke-width="1" stroke-dasharray="4 6" />
							<circle cx="100" cy="100" r="56" stroke-width="1.2" />
							<ellipse cx="100" cy="100" rx="92" ry="34" transform="rotate(-24 100 100)" stroke-width="1" />
							<circle cx="156" cy="68" r="4" fill="currentColor" />
						</svg>

						<div class="star-card-top">
							<div class="star-back-head">
								<span class="star-back-bar"></span>
								<span class="star-back-title truncate">
									{pickedFriend.title}
								</span>
							</div>
						</div>

						<!-- Centerpiece Description -->
						<div class="star-back-body">
							<div class="star-back-label">简介</div>
							<p
								class="star-back-desc line-clamp-3"
								class:is-latin-desc={isLatinOnly(pickedFriend.desc)}
							>
								{pickedFriend.desc || "这位茶友很神秘，还没有写下简介。"}
							</p>
						</div>

						<div class="star-card-footer">
							<span class="star-card-back-url truncate">
								{resolveHref(pickedFriend.siteurl)}
							</span>
							<a
								href={resolveHref(pickedFriend.siteurl)}
								target="_blank"
								rel="noopener noreferrer"
								aria-label={`访问 ${pickedFriend.title}`}
								title={`访问 ${pickedFriend.title}`}
								data-visit-arrow
								class="star-visit-arrow group/arrow"
								class:is-arrow-entering={pickupPhase === "entering"}
								class:is-arrow-closing={pickupPhase === "closing"}
								on:click={(e) => pickedFriend && handleVisitClick(e, pickedFriend)}
							>
								<svg
									class="star-visit-arrow-icon transition-transform duration-200 group-hover/arrow:translate-x-0.5 group-hover/arrow:-translate-y-0.5"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2.3"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<path d="M7 17L17 7M9 7h8v8" />
								</svg>
							</a>
						</div>
					</div>
				</div>
			</div>
		</div>
	{/if}

	<!-- Apply Friend Link Flip-Expand Sub-Page Modal (always mounted so Astro slot stays intact) -->
	{#if hasApplySection}
		<!-- svelte-ignore a11y-click-events-have-key-events -->
		<!-- svelte-ignore a11y-no-static-element-interactions -->
		<div
			bind:this={applyBackdropEl}
			use:portalToBody
			class="star-apply-backdrop"
			class:is-visible={applyPhase !== "idle"}
			class:is-open={applyPhase === "open"}
			class:is-closing={applyPhase === "closing"}
			style="
				--apply-dx: {applyFlipDx}px;
				--apply-dy: {applyFlipDy}px;
				--apply-sx: {applyFlipSx};
				--apply-sy: {applyFlipSy};
				--apply-btn-w: {applyBtnW}px;
				--apply-btn-h: {applyBtnH}px;
			"
			role="dialog"
			aria-modal="true"
			aria-hidden={applyPhase === "idle"}
			aria-label="申请友链"
			on:click={(e) => {
				if (e.target === e.currentTarget) closeApplyModal();
			}}
		>
			<div
				bind:this={applySheetEl}
				class="star-apply-sheet"
				class:is-opening-start={applyPhase === "opening-start"}
				class:is-open={applyPhase === "open"}
				class:is-closing={applyPhase === "closing"}
			>
				<!-- Back Face (shown at rotateY(180deg) when leaving/landing on the button) -->
				<div class="star-apply-btn-face" aria-hidden="true">
					<div class="star-apply-btn-face-label">
						<span>申请友链</span>
						<svg class="star-apply-btn-face-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
							<path d="M12 5v14M5 12h14" />
						</svg>
					</div>
				</div>

				<!-- Front Face (the actual sub-page modal shown at rotateY(0deg)) -->
				<div class="star-apply-page-face">
					<div class="star-apply-header">
						<div class="flex items-center gap-3 min-w-0">
							<span class="w-2.5 h-6 rounded-full bg-[var(--accent-vivid)] shrink-0"></span>
							<h2 class="text-xl sm:text-2xl font-bold text-[var(--ink)] leading-tight truncate">
								申请友链
							</h2>
						</div>
						<button
							type="button"
							on:click={closeApplyModal}
							aria-label="关闭申请友链"
							title="关闭（Esc）"
							class="star-apply-close"
						>
							<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
								<path d="M18 6L6 18M6 6l12 12" />
							</svg>
						</button>
					</div>

					<div class="star-apply-body">
						<slot />
					</div>
				</div>
			</div>
		</div>
	{/if}

	<!-- Interstellar Friend Visit Warp Overlay -->
	{#if warpPortal}
		<div
			use:portalToBody
			class="star-warp-portal"
			class:is-expanded={warpPortal.phase === "warming" || warpPortal.phase === "warping" || warpPortal.phase === "returning" || warpPortal.phase === "returning-converge"}
			class:is-warping={warpPortal.phase === "warping"}
			class:is-canceling={warpPortal.phase === "canceling"}
			class:is-returning={warpPortal.phase === "returning"}
			class:is-returning-converge={warpPortal.phase === "returning-converge"}
			class:is-returning-close={warpPortal.phase === "returning-close"}
			style="
				--warp-accent: {warpPortal.accent};
				--warp-x: {warpPortal.originX}px;
				--warp-y: {warpPortal.originY}px;
				--warp-r: {warpPortal.maxRadius}px;
			"
			role="dialog"
			aria-modal="true"
			aria-label={warpPortal.phase === "returning" || warpPortal.phase === "returning-converge" || warpPortal.phase === "returning-close"
				? `已从 ${warpPortal.friend.title} 返航`
				: `正在前往 ${warpPortal.friend.title}`}
		>
			<div class="star-warp-bg" aria-hidden="true"></div>
			<div class="star-warp-streaks" aria-hidden="true">
				{#each WARP_STREAKS as streak}
					<span
						class="star-warp-streak"
						style="
							--streak-angle: {streak.angle}deg;
							--streak-delay: {streak.delay}ms;
							--streak-len: {streak.len}px;
							--streak-offset: {streak.offset}px;
							--streak-edge: {streak.edgeDist};
							--streak-shoot: {streak.shootDist};
						"
					></span>
				{/each}
			</div>

			<div class="star-warp-core">
				<div class="star-warp-avatar-wrap">
					<span class="star-warp-orbit star-warp-orbit-outer" aria-hidden="true"></span>
					<span class="star-warp-orbit star-warp-orbit-inner" aria-hidden="true"></span>
					<img
						src={warpPortal.friend.imgurl}
						alt={warpPortal.friend.title}
						class="star-warp-avatar"
						referrerpolicy="no-referrer"
					/>
				</div>

				<div class="star-warp-kicker">
					{warpPortal.phase === "returning" || warpPortal.phase === "returning-converge" || warpPortal.phase === "returning-close"
						? "WELCOME BACK"
						: "WARP DESTINATION"}
				</div>
				<h3 class="star-warp-title">{warpPortal.friend.title}</h3>
				<div class="star-warp-host">{warpPortal.host}</div>

				<div class="star-warp-status">
					<span class="star-warp-dot" aria-hidden="true"></span>
					<span>{warpPortal.statusText}</span>
				</div>
			</div>

			{#if warpPortal.phase === "expanding" || warpPortal.phase === "warming"}
				<div class="star-warp-actions">
					<button
						type="button"
						class="star-warp-action-btn"
						on:click={cancelWarp}
					>
						取消
					</button>
					<button
						type="button"
						class="star-warp-action-btn star-warp-action-primary"
						on:click={launchWarp}
					>
						立即起飞 →
					</button>
				</div>
			{/if}

			<div class="star-warp-flash" aria-hidden="true"></div>
		</div>
	{/if}
</section>

<style>
	.star-cosmos {
		background:
			radial-gradient(ellipse 80% 55% at 50% 0%, #171625 0%, #0d0d15 55%, #08080d 100%);
	}

	.star-nebula {
		inset: min(-35%, -220px);
		background-image:
			radial-gradient(ellipse 30% 28% at 30% 34%, rgba(238, 124, 55, 0.14), transparent 72%),
			radial-gradient(ellipse 28% 26% at 72% 32%, rgba(82, 191, 166, 0.12), transparent 72%),
			radial-gradient(ellipse 34% 28% at 52% 72%, rgba(116, 173, 217, 0.12), transparent 75%);
		will-change: transform;
	}

	.star-nebula-deep {
		inset: min(-35%, -220px);
		background-image:
			radial-gradient(ellipse 24% 22% at 66% 64%, rgba(234, 178, 78, 0.08), transparent 70%),
			radial-gradient(ellipse 26% 22% at 34% 68%, rgba(232, 122, 134, 0.08), transparent 70%);
		will-change: transform;
	}

	.star-sky-layer {
		cursor: grab;
		touch-action: none;
		isolation: isolate;
	}

	.star-sky-layer.is-panning {
		cursor: grabbing;
	}

	.star-sky-layer.is-panning .star-drift-card {
		cursor: grabbing;
	}

	.star-hud-pill {
		padding: 0.25rem 0.7rem;
		border-radius: 9999px;
		font-size: 0.74rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.72);
		background: rgba(255, 255, 255, 0.08);
		border: 1px solid rgba(255, 255, 255, 0.13);
		backdrop-filter: blur(10px);
		cursor: pointer;
		transition:
			color 0.18s ease,
			background-color 0.18s ease,
			border-color 0.18s ease;
	}

	.star-hud-pill:hover {
		color: #ffffff;
		border-color: rgba(238, 124, 55, 0.55);
		background: rgba(238, 124, 55, 0.18);
	}

	.star-hud-pill.is-active {
		color: #ffffff;
		background: #ee7c37;
		border-color: #ee7c37;
		box-shadow: 0 4px 16px -4px rgba(238, 124, 55, 0.55);
	}

	.star-hud-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		height: 2.1rem;
		padding: 0 0.85rem;
		border-radius: 0.65rem;
		font-size: 0.76rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.84);
		background: rgba(255, 255, 255, 0.08);
		border: 1px solid rgba(255, 255, 255, 0.14);
		backdrop-filter: blur(12px);
		cursor: pointer;
		transition:
			color 0.18s ease,
			background-color 0.18s ease,
			border-color 0.18s ease;
	}

	.star-hud-btn:hover {
		color: #ffffff;
		background: rgba(255, 255, 255, 0.15);
		border-color: rgba(255, 255, 255, 0.28);
	}

	.star-hud-btn-accent {
		background: rgba(238, 124, 55, 0.2);
		border-color: rgba(238, 124, 55, 0.45);
		color: #ffd5b8;
	}

	.star-hud-btn-accent:hover {
		background: #ee7c37;
		border-color: #ee7c37;
		color: #ffffff;
	}

	/* Bottom-Right Minimal Zoom Dock */
	.star-zoom-dock {
		display: inline-flex;
		align-items: center;
		gap: 0.125rem;
		padding: 0.2rem;
		border-radius: 0.75rem;
		background: rgba(18, 18, 28, 0.72);
		border: 1px solid rgba(255, 255, 255, 0.14);
		backdrop-filter: blur(12px);
		box-shadow: 0 10px 28px -10px rgba(0, 0, 0, 0.65);
	}

	.star-zoom-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 0.5rem;
		color: rgba(255, 255, 255, 0.78);
		cursor: pointer;
		transition: all 0.16s ease;
	}

	.star-zoom-btn:hover:not(:disabled) {
		color: #ffffff;
		background: rgba(255, 255, 255, 0.12);
	}

	.star-zoom-btn:disabled {
		opacity: 0.32;
		cursor: default;
	}

	.star-zoom-value {
		min-width: 3.1rem;
		height: 1.75rem;
		padding: 0 0.35rem;
		border-radius: 0.5rem;
		font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
		font-size: 0.72rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.86);
		cursor: pointer;
		transition: all 0.16s ease;
	}

	.star-zoom-value:hover {
		color: #ffffff;
		background: rgba(255, 255, 255, 0.12);
	}

	/* Shared Proportional Physical Business Card Surface (em-scaled across 340x168 & 816x403) */
	.star-card-surface {
		border-radius: 1em;
		padding: 1.02em 1.28em 0.94em;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		background: linear-gradient(
			140deg,
			rgba(34, 33, 46, 0.95) 0%,
			rgba(20, 20, 29, 0.97) 58%,
			rgba(15, 16, 24, 0.99) 100%
		);
		border: 1px solid rgba(255, 255, 255, 0.18);
		/* 1px transparent outline activates GPU smooth edge anti-aliasing on rotated quads */
		outline: 1px solid transparent;
		-webkit-font-smoothing: antialiased;
		box-shadow:
			0 1.1em 2.7em -0.6em rgba(0, 0, 0, 0.85),
			0 0 1.65em -0.3em var(--card-accent-soft, rgba(238, 124, 55, 0.28)),
			inset 0 1px 0 rgba(255, 255, 255, 0.22);
	}

	.star-card-top {
		position: relative;
		z-index: 10;
		min-height: 1.25em;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5em;
	}

	.star-card-tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35em;
	}

	.star-card-tags-end {
		justify-content: flex-end;
		flex-shrink: 0;
	}

	.star-footer-right {
		display: flex;
		align-items: center;
		gap: 0.55em;
		flex-shrink: 0;
	}

	.star-card-tag {
		font-size: 0.62em;
		line-height: 1.3;
		padding: 0.22em 0.68em;
		border-radius: 0.45em;
		background: var(--card-accent-soft, rgba(238, 124, 55, 0.22));
		color: var(--card-accent, #ee7c37);
		border: 1px solid color-mix(in srgb, var(--card-accent, #ee7c37) 40%, transparent);
		font-weight: 600;
	}

	.star-card-body {
		position: relative;
		z-index: 10;
		margin: auto 0;
		display: flex;
		align-items: center;
		gap: 0.9em;
		min-width: 0;
		padding: 0.15em 0 0.35em;
	}

	.star-card-avatar {
		width: 3.55em;
		height: 3.55em;
		border-radius: 0.8em;
		overflow: hidden;
		background: rgba(255, 255, 255, 0.1);
		box-shadow:
			0 0 0 1.5px color-mix(in srgb, var(--card-accent, #ee7c37) 65%, transparent),
			0 0.45em 1.2em -0.25em rgba(0, 0, 0, 0.7);
		flex-shrink: 0;
	}

	.star-card-title {
		font-family: var(--font-display);
		font-size: 1.9em;
		font-weight: 700;
		color: #ffffff;
		line-height: 1.12;
		letter-spacing: -0.015em;
		text-wrap: balance;
	}

	.star-card-footer {
		position: relative;
		z-index: 10;
		height: 2.6em;
		flex-shrink: 0;
		padding-top: 0.55em;
		border-top: 1px solid rgba(255, 255, 255, 0.14);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.65em;
	}

	.star-card-url-label {
		font-size: 0.58em;
		color: rgba(255, 255, 255, 0.48);
		margin-bottom: 0.15em;
		line-height: 1.2;
	}

	.star-card-url {
		font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
		font-size: 0.72em;
		color: rgba(255, 255, 255, 0.86);
		line-height: 1.3;
	}

	.star-card-back-url {
		font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
		font-size: 0.6em;
		color: rgba(255, 255, 255, 0.58);
	}

	/* Floating Drifting Business Card: dynamic 2-tier LOD (no will-change lock so zoomed cards stay razor-sharp!) */
	.star-drift-card {
		position: absolute;
		top: 0;
		left: 0;
		transform-origin: center center;
		contain: layout style paint;
		cursor: pointer;
		transition:
			border-color 0.2s ease,
			box-shadow 0.2s ease;
	}

	.star-drift-card:hover {
		border-color: var(--card-accent, #ee7c37);
		box-shadow:
			0 1.2em 2.9em -0.5em rgba(0, 0, 0, 0.9),
			0 0 2em -0.2em var(--card-accent-soft, rgba(238, 124, 55, 0.52)),
			inset 0 1px 0 rgba(255, 255, 255, 0.3);
	}

	/* Star-map Overview Grid Card: exact 340:168 ratio + 4cqi (= width/25) matches 3D picked card 1:1! */
	.star-grid-slot {
		display: block;
		width: 100%;
		aspect-ratio: 340 / 168;
		container-type: inline-size;
		cursor: pointer;
	}

	.star-grid-card {
		position: relative;
		width: 100%;
		height: 100%;
		font-size: 4cqi;
		contain: layout style paint;
		transition:
			border-color 0.2s ease,
			box-shadow 0.2s ease;
	}

	.star-grid-slot:hover .star-grid-card {
		border-color: var(--card-accent, #ee7c37);
		box-shadow:
			0 1.2em 2.9em -0.5em rgba(0, 0, 0, 0.9),
			0 0 2em -0.2em var(--card-accent-soft, rgba(238, 124, 55, 0.52)),
			inset 0 1px 0 rgba(255, 255, 255, 0.3);
	}

	/* Constant-blur GPU-composited backdrop veil (opacity-only fade prevents per-frame blur jank) */
	.star-backdrop-veil {
		background-color: rgba(5, 6, 11, 0.72);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		will-change: opacity;
	}

	/* FLIP 2D Flight Container + 3D Perspective Viewport (native 1:1 size, NO will-change lock!) */
	.star-3d-flight {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: center center;
		pointer-events: none;
	}

	.star-3d-flight .star-card-surface {
		border-width: 1.5px;
	}

	.star-3d-flight .star-card-footer {
		border-top-width: 1.5px;
	}

	.star-3d-flight .star-card-avatar {
		box-shadow:
			0 0 0 3px color-mix(in srgb, var(--card-accent, #ee7c37) 65%, transparent),
			0 0.45em 1.2em -0.25em rgba(0, 0, 0, 0.7);
	}

	.star-back-orbit {
		position: absolute;
		right: -1.6em;
		top: -1.6em;
		width: 11em;
		height: 11em;
		color: var(--card-accent, #ee7c37);
		opacity: 0.15;
	}

	.star-back-head {
		display: flex;
		align-items: center;
		gap: 0.4em;
		min-width: 0;
	}

	.star-back-bar {
		width: 0.22em;
		height: 0.75em;
		border-radius: 9999px;
		background: var(--card-accent, #ee7c37);
		flex-shrink: 0;
	}

	.star-back-title {
		font-size: 0.68em;
		font-weight: 600;
		color: rgba(255, 255, 255, 0.84);
	}

	.star-back-body {
		position: relative;
		z-index: 10;
		margin: auto 0;
		padding: 0.5em 0;
	}

	.star-back-label {
		font-size: 0.62em;
		font-weight: 500;
		color: color-mix(in srgb, var(--card-accent, #ee7c37) 88%, transparent);
		margin-bottom: 0.45em;
	}

	.star-back-desc {
		font-size: 0.92em;
		line-height: 1.55;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.93);
	}

	.star-back-desc.is-latin-desc {
		font-family: var(--font-display);
		letter-spacing: 0.03em;
	}

	/* True 3D Interactive Card (no will-change lock so Blink rasterizes at full native DPR) */
	.star-3d-card {
		position: relative;
		width: 100%;
		height: 100%;
		transform-style: preserve-3d;
		cursor: grab;
		touch-action: none;
		pointer-events: auto;
	}

	.star-3d-card.is-dragging {
		cursor: grabbing;
	}

	.star-3d-slice {
		pointer-events: none;
		position: absolute;
		inset: 0.5px;
		border-radius: 1em;
		border: none;
		outline: 1px solid transparent;
		background: linear-gradient(145deg, #2b2b3c 0%, #1d1d2a 100%);
		backface-visibility: visible;
		-webkit-backface-visibility: visible;
	}

	.star-3d-slice.is-mid {
		background: linear-gradient(145deg, #35354a 0%, #242434 100%);
	}

	.star-3d-slice.is-glow {
		background: color-mix(in srgb, var(--card-accent, #ee7c37) 42%, #2c2c3f);
	}

	.star-3d-slice.is-core {
		background: color-mix(in srgb, var(--card-accent, #ee7c37) 78%, #ffffff 10%);
	}

	.star-3d-face {
		position: absolute;
		inset: 0;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
	}

	.star-3d-front {
		transform: translateZ(4.5px);
	}

	.star-3d-back {
		transform: rotateY(180deg) translateZ(4.5px);
		background: linear-gradient(
			145deg,
			rgba(26, 25, 38, 0.98) 0%,
			rgba(15, 16, 24, 0.99) 100%
		);
	}

	/* When resting flat at scale=1, hide internal slices & zero Z-offset for 100% crisp 1:1 native text */
	.star-3d-card.is-resting-flat .star-3d-slice {
		visibility: hidden;
	}

	.star-3d-card.is-resting-flat .star-3d-front {
		transform: none;
	}

	.star-3d-card.is-resting-flat .star-3d-back {
		transform: rotateY(180deg);
	}

	.star-3d-glare {
		pointer-events: none;
		position: absolute;
		inset: 0;
		background: radial-gradient(
			circle at var(--glare-x, 50%) var(--glare-y, 35%),
			rgba(255, 255, 255, 0.16) 0%,
			var(--card-accent-soft, rgba(238, 124, 55, 0.12)) 26%,
			transparent 62%
		);
		mix-blend-mode: screen;
		opacity: 1;
	}

	.star-3d-glare.is-glare-entering {
		animation: star-glare-fade-in var(--glare-in-duration, 0.52s) cubic-bezier(0.22, 0.88, 0.2, 1) forwards;
	}

	.star-3d-glare.is-glare-closing {
		animation: star-glare-fade-out var(--glare-out-duration, 0.48s) cubic-bezier(0.25, 0.1, 0.25, 1) forwards;
	}

	@keyframes star-glare-fade-in {
		0% {
			opacity: 0;
		}
		100% {
			opacity: 1;
		}
	}

	@keyframes star-glare-fade-out {
		0% {
			opacity: var(--glare-start, 1);
		}
		45% {
			opacity: calc(var(--glare-start, 1) * 0.58);
		}
		82% {
			opacity: calc(var(--glare-start, 1) * 0.16);
		}
		100% {
			opacity: 0;
		}
	}

	.star-3d-grid-bg {
		pointer-events: none;
		position: absolute;
		inset: 0;
		opacity: 0.18;
		background-image: radial-gradient(rgba(255, 255, 255, 0.35) 1px, transparent 1px);
		background-size: 0.85em 0.85em;
		mask-image: linear-gradient(to bottom right, rgba(0, 0, 0, 0.75), transparent 80%);
	}

	.star-corner {
		pointer-events: none;
		position: absolute;
		width: 0.55em;
		height: 0.55em;
		border-color: rgba(255, 255, 255, 0.24);
		border-style: solid;
	}

	.star-corner.tl {
		top: 0.55em;
		left: 0.55em;
		border-width: 1.5px 0 0 1.5px;
		border-top-left-radius: 0.2em;
	}

	.star-corner.tr {
		top: 0.55em;
		right: 0.55em;
		border-width: 1.5px 1.5px 0 0;
		border-top-right-radius: 0.2em;
	}

	.star-corner.bl {
		bottom: 0.55em;
		left: 0.55em;
		border-width: 0 0 1.5px 1.5px;
		border-bottom-left-radius: 0.2em;
	}

	/* Clean Circular Bottom-Right Visit Arrow (proportional em) */
	.star-visit-arrow {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.95em;
		height: 1.95em;
		border-radius: 9999px;
		background: var(--card-accent, #ee7c37);
		color: #ffffff;
		box-shadow: 0 0.3em 0.9em -0.15em var(--card-accent, #ee7c37);
		transition:
			transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
			filter 0.18s ease;
		flex-shrink: 0;
	}

	.star-visit-arrow-icon {
		width: 0.88em;
		height: 0.88em;
	}

	.star-visit-arrow:hover {
		transform: scale(1.08);
		filter: brightness(1.08);
	}

	.star-visit-arrow:active {
		transform: scale(0.94);
	}

	.star-visit-arrow.is-arrow-entering {
		pointer-events: none;
		animation: star-arrow-in var(--glare-in-duration, 0.58s) cubic-bezier(0.22, 0.9, 0.25, 1) forwards;
	}

	.star-visit-arrow.is-arrow-closing {
		pointer-events: none;
		animation: star-arrow-out var(--glare-out-duration, 0.56s) cubic-bezier(0.25, 0.1, 0.25, 1) forwards;
	}

	@keyframes star-arrow-in {
		0%,
		20% {
			opacity: 0;
			transform: scale(0.76);
		}
		100% {
			opacity: 1;
			transform: scale(1);
		}
	}

	@keyframes star-arrow-out {
		0% {
			opacity: 1;
			transform: scale(1);
		}
		68%,
		100% {
			opacity: 0;
			transform: scale(0.76);
		}
	}

	/* Synchronized tag slide to seamlessly bridge the 1.95em visit arrow + 0.55em gap on open/close */
	.star-picked-tags.is-tags-entering {
		animation: star-tags-in var(--glare-in-duration, 0.58s) cubic-bezier(0.22, 0.9, 0.25, 1) forwards;
	}

	.star-picked-tags.is-tags-closing {
		animation: star-tags-out var(--glare-out-duration, 0.56s) cubic-bezier(0.22, 0.9, 0.25, 1) forwards;
	}

	@keyframes star-tags-in {
		0%,
		10% {
			transform: translate3d(2.5em, 0, 0);
		}
		100% {
			transform: translate3d(0, 0, 0);
		}
	}

	@keyframes star-tags-out {
		0% {
			transform: translate3d(0, 0, 0);
		}
		82%,
		100% {
			transform: translate3d(2.5em, 0, 0);
		}
	}

	/* ========================================================================= */
	/* Minecraft True 3D Pixel TNT Cube (NO filter on cube -> preserves 3D!)     */
	/* ========================================================================= */
	.mc-tnt-stage {
		perspective: 840px;
	}

	.mc-tnt-shadow {
		position: absolute;
		width: 130px;
		height: 36px;
		border-radius: 9999px;
		background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.72) 0%, transparent 72%);
	}

	.mc-tnt-cube {
		--tnt-size: clamp(104px, 12vw, 132px);
		--tnt-half: calc(var(--tnt-size) / 2);
		position: relative;
		width: var(--tnt-size);
		height: var(--tnt-size);
		transform-style: preserve-3d;
	}

	.mc-tnt-face {
		position: absolute;
		inset: 0;
		image-rendering: pixelated;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
	}

	/* Directional voxel lighting via ::before (never uses CSS filter, keeping preserve-3d intact) */
	.mc-tnt-face::before {
		content: "";
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.mc-tnt-face::after {
		content: "";
		position: absolute;
		inset: 0;
		background: #ffffff;
		opacity: 0;
		pointer-events: none;
	}

	.mc-tnt-cube.is-tnt-flash .mc-tnt-face::after {
		opacity: 0.92;
	}

	.mc-tnt-front {
		transform: translateZ(var(--tnt-half));
	}

	.mc-tnt-back {
		transform: rotateY(180deg) translateZ(var(--tnt-half));
	}

	.mc-tnt-back::before {
		background: rgba(0, 0, 0, 0.14);
	}

	.mc-tnt-right {
		transform: rotateY(90deg) translateZ(var(--tnt-half));
	}

	.mc-tnt-right::before {
		background: rgba(0, 0, 0, 0.24);
	}

	.mc-tnt-left {
		transform: rotateY(-90deg) translateZ(var(--tnt-half));
	}

	.mc-tnt-left::before {
		background: rgba(0, 0, 0, 0.12);
	}

	.mc-tnt-top {
		transform: rotateX(90deg) translateZ(var(--tnt-half));
	}

	.mc-tnt-top::before {
		background: rgba(255, 255, 255, 0.08);
	}

	.mc-tnt-bottom {
		transform: rotateX(-90deg) translateZ(var(--tnt-half));
	}

	.mc-tnt-bottom::before {
		background: rgba(0, 0, 0, 0.36);
	}

	.mc-blast-flash {
		background: rgba(255, 255, 255, 0.92);
	}

	/* ========================================================================= */
	/* Mobile GPU & Compositor Optimizations                                     */
	/* ========================================================================= */
	.is-mobile-cosmos .star-nebula {
		inset: -15%;
		will-change: auto;
	}

	.is-mobile-cosmos .star-hud-pill,
	.is-mobile-cosmos .star-hud-btn,
	.is-mobile-cosmos .star-zoom-dock {
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
		background: rgba(18, 19, 30, 0.84);
	}

	.is-mobile-cosmos .star-hud-pill.is-active {
		background: #ee7c37;
	}

	.is-mobile-cosmos .star-hud-btn-accent {
		background: rgba(238, 124, 55, 0.28);
	}

	.is-mobile-cosmos .star-card-surface {
		box-shadow:
			0 0.65em 1.4em -0.45em rgba(0, 0, 0, 0.72),
			inset 0 1px 0 rgba(255, 255, 255, 0.18);
	}

	.is-mobile-cosmos .star-3d-grid-bg {
		mask-image: none;
		-webkit-mask-image: none;
		opacity: 0.1;
	}

	.is-mobile-cosmos .star-backdrop-veil {
		background-color: rgba(5, 6, 11, 0.82);
		backdrop-filter: blur(4px);
		-webkit-backdrop-filter: blur(4px);
	}

	/* ============================================================================
	 * Interstellar Friend Visit Warp Portal (Color Bloom -> Warmup -> Hyperspace)
	 * ========================================================================== */
	.star-warp-portal {
		position: fixed;
		inset: 0;
		z-index: 9999;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		color: #ffffff;
		clip-path: circle(18px at var(--warp-x, 50%) var(--warp-y, 50%));
		transition: clip-path 0.42s cubic-bezier(0.22, 1, 0.36, 1);
		will-change: clip-path;
	}

	.star-warp-portal.is-expanded {
		clip-path: circle(var(--warp-r, 150vmax) at var(--warp-x, 50%) var(--warp-y, 50%));
	}

	.star-warp-portal.is-canceling {
		clip-path: circle(0px at var(--warp-x, 50%) var(--warp-y, 50%));
		transition: clip-path 0.28s cubic-bezier(0.4, 0, 1, 1);
	}

	.star-warp-portal.is-returning,
	.star-warp-portal.is-returning-converge,
	.star-warp-portal.is-returning-close {
		pointer-events: none;
	}

	.star-warp-portal.is-returning,
	.star-warp-portal.is-returning-converge {
		transition: none;
	}

	.star-warp-portal.is-returning-close {
		clip-path: circle(16px at var(--warp-x, 50%) var(--warp-y, 50%));
		opacity: 0;
		transition:
			clip-path 0.58s cubic-bezier(0.22, 1, 0.36, 1),
			opacity 0.14s ease 0.46s;
	}

	/* Phase 1: Parked visibly along all 4 edges & corners while page finishes settling */
	.star-warp-portal.is-returning .star-warp-streak {
		opacity: 0.78;
		background: linear-gradient(90deg, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0) 100%);
		transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-edge, 42vmax)) scaleX(1.55);
	}

	/* Phase 2: Rush inward from all edges & corners into the center badge */
	.star-warp-portal.is-returning-converge .star-warp-streak {
		opacity: 0.78;
		background: linear-gradient(90deg, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0) 100%);
		transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-edge, 42vmax)) scaleX(1.55);
		animation: star-warp-converge 0.54s cubic-bezier(0.22, 1, 0.36, 1) var(--streak-delay, 0ms) forwards;
	}

	@keyframes star-warp-converge {
		0% {
			opacity: 0.85;
			transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-edge, 42vmax)) scaleX(1.55);
		}
		35% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-offset, 44px)) scaleX(0.18);
		}
	}

	.star-warp-portal.is-returning .star-warp-core,
	.star-warp-portal.is-returning-converge .star-warp-core {
		opacity: 1;
		transform: scale(1);
		filter: none;
		transition: opacity 0.2s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.star-warp-portal.is-returning-close .star-warp-core {
		opacity: 0;
		transform: scale(0.86);
		transition: opacity 0.26s ease, transform 0.38s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.star-warp-portal.is-returning .star-warp-flash {
		animation: star-warp-return-flash 0.22s ease-out forwards;
	}

	@keyframes star-warp-return-flash {
		from {
			opacity: 0.62;
		}
		to {
			opacity: 0;
		}
	}

	.star-warp-bg {
		position: absolute;
		inset: 0;
		background:
			radial-gradient(
				circle at var(--warp-x, 50%) var(--warp-y, 50%),
				color-mix(in srgb, var(--warp-accent, #ee7c37) 92%, #ffffff 8%) 0%,
				var(--warp-accent, #ee7c37) 42%,
				color-mix(in srgb, var(--warp-accent, #ee7c37) 58%, #0b0d17 42%) 100%
			);
		transition: transform 0.44s cubic-bezier(0.4, 0, 0.2, 1), filter 0.44s ease;
	}

	.star-warp-portal.is-warping .star-warp-bg {
		transform: scale(1.16);
		filter: brightness(1.18) saturate(1.15);
	}

	.star-warp-streaks {
		position: absolute;
		inset: 0;
		pointer-events: none;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.star-warp-streak {
		position: absolute;
		left: 50%;
		top: 50%;
		width: var(--streak-len, 80px);
		height: 2px;
		border-radius: 9999px;
		background: linear-gradient(90deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.9) 100%);
		transform-origin: left center;
		transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-offset, 50px)) scaleX(0.2);
		opacity: 0;
	}

	.star-warp-portal.is-warping .star-warp-streak {
		animation: star-warp-shoot 0.42s cubic-bezier(0.12, 0.85, 0.22, 1) var(--streak-delay, 0ms) forwards;
	}

	@keyframes star-warp-shoot {
		0% {
			opacity: 0;
			transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-offset, 48px)) scaleX(0.25);
		}
		22% {
			opacity: 0.95;
		}
		100% {
			opacity: 0;
			transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-shoot, 56vmax)) scaleX(3.2);
		}
	}

	.star-warp-core {
		position: relative;
		z-index: 2;
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		padding: 1.5rem;
		max-width: 24rem;
		opacity: 0;
		transform: translateY(14px) scale(0.94);
		transition:
			opacity 0.32s cubic-bezier(0.22, 1, 0.36, 1) 0.14s,
			transform 0.38s cubic-bezier(0.22, 1, 0.36, 1) 0.14s,
			filter 0.34s ease;
	}

	.star-warp-portal.is-expanded .star-warp-core {
		opacity: 1;
		transform: translateY(0) scale(1);
	}

	.star-warp-portal.is-warping .star-warp-core {
		opacity: 0;
		transform: scale(1.26) translateZ(0);
		filter: blur(8px);
		transition:
			opacity 0.34s cubic-bezier(0.4, 0, 1, 1),
			transform 0.42s cubic-bezier(0.32, 0, 0.2, 1),
			filter 0.34s ease;
	}

	.star-warp-portal.is-canceling .star-warp-core {
		opacity: 0;
		transform: scale(0.92);
		transition: opacity 0.15s ease, transform 0.15s ease;
	}

	.star-warp-avatar-wrap {
		position: relative;
		width: 5.5rem;
		height: 5.5rem;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 1.25rem;
	}

	.star-warp-orbit {
		position: absolute;
		inset: 0;
		border-radius: 9999px;
		border: 1.5px solid rgba(255, 255, 255, 0.32);
	}

	.star-warp-orbit-outer {
		inset: -10px;
		border-style: dashed;
		animation: star-warp-spin 10s linear infinite;
	}

	.star-warp-orbit-inner {
		inset: -3px;
		border-color: rgba(255, 255, 255, 0.55);
		animation: star-warp-pulse 1.8s ease-in-out infinite;
	}

	@keyframes star-warp-spin {
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes star-warp-pulse {
		0%,
		100% {
			transform: scale(1);
			opacity: 0.55;
		}
		50% {
			transform: scale(1.08);
			opacity: 0.95;
		}
	}

	.star-warp-avatar {
		width: 4.5rem;
		height: 4.5rem;
		border-radius: 9999px;
		object-fit: cover;
		border: 2.5px solid rgba(255, 255, 255, 0.9);
		box-shadow: 0 12px 32px rgba(0, 0, 0, 0.26);
		background: rgba(15, 17, 26, 0.35);
	}

	.star-warp-kicker {
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 0.68rem;
		letter-spacing: 0.22em;
		text-transform: uppercase;
		color: rgba(255, 255, 255, 0.78);
		margin-bottom: 0.35rem;
	}

	.star-warp-title {
		font-family: var(--font-display);
		font-size: 1.5rem;
		font-weight: 800;
		line-height: 1.25;
		color: #ffffff;
		text-shadow: 0 2px 16px rgba(0, 0, 0, 0.2);
	}

	.star-warp-host {
		margin-top: 0.35rem;
		font-family: var(--font-mono, ui-monospace, monospace);
		font-size: 0.8rem;
		color: rgba(255, 255, 255, 0.85);
		padding: 0.2rem 0.65rem;
		border-radius: 9999px;
		background: rgba(0, 0, 0, 0.18);
		border: 1px solid rgba(255, 255, 255, 0.2);
	}

	.star-warp-status {
		margin-top: 1.35rem;
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.8rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.92);
	}

	.star-warp-dot {
		width: 0.48rem;
		height: 0.48rem;
		border-radius: 9999px;
		background: #ffffff;
		box-shadow: 0 0 10px rgba(255, 255, 255, 0.85);
		animation: star-warp-dot-blink 1.1s ease-in-out infinite;
	}

	@keyframes star-warp-dot-blink {
		0%,
		100% {
			opacity: 0.35;
			transform: scale(0.8);
		}
		50% {
			opacity: 1;
			transform: scale(1.15);
		}
	}

	.star-warp-actions {
		position: fixed;
		bottom: max(1.75rem, env(safe-area-inset-bottom, 0px));
		left: 50%;
		transform: translateX(-50%);
		z-index: 3;
		display: inline-flex;
		align-items: center;
		gap: 0.65rem;
		opacity: 0;
		transition: opacity 0.28s ease 0.22s;
	}

	.star-warp-portal.is-expanded .star-warp-actions {
		opacity: 1;
	}

	.star-warp-action-btn {
		padding: 0.45rem 0.95rem;
		border-radius: 9999px;
		font-size: 0.78rem;
		font-weight: 600;
		color: rgba(255, 255, 255, 0.92);
		background: rgba(0, 0, 0, 0.22);
		border: 1px solid rgba(255, 255, 255, 0.26);
		backdrop-filter: blur(8px);
		cursor: pointer;
		transition:
			background-color 0.16s ease,
			transform 0.16s ease;
	}

	.star-warp-action-btn:hover {
		background: rgba(0, 0, 0, 0.34);
		transform: translateY(-1px);
	}

	.star-warp-action-primary {
		background: rgba(255, 255, 255, 0.2);
		border-color: rgba(255, 255, 255, 0.45);
	}

	.star-warp-action-primary:hover {
		background: rgba(255, 255, 255, 0.3);
	}

	.star-warp-flash {
		position: absolute;
		inset: 0;
		z-index: 4;
		pointer-events: none;
		background: radial-gradient(circle at 50% 50%, #ffffff 0%, rgba(255, 255, 255, 0.92) 100%);
		opacity: 0;
		transition: opacity 0.24s ease-in 0.16s;
	}

	.star-warp-portal.is-warping .star-warp-flash {
		opacity: 1;
	}

	/* ============================================================================
	 * Apply Friend Link Flip-Expand Sub-Page Modal
	 * ========================================================================== */
	.star-apply-backdrop {
		position: fixed;
		inset: 0;
		z-index: 9990;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		background-color: rgba(6, 8, 15, 0);
		backdrop-filter: blur(0px);
		-webkit-backdrop-filter: blur(0px);
		visibility: hidden;
		pointer-events: none;
		transition:
			background-color 0.36s ease,
			backdrop-filter 0.36s ease,
			-webkit-backdrop-filter 0.36s ease;
	}

	.star-apply-backdrop.is-visible {
		visibility: visible;
	}

	.star-apply-backdrop.is-open {
		pointer-events: auto;
		background-color: rgba(6, 8, 15, 0.72);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
	}

	.star-apply-backdrop.is-closing {
		pointer-events: none;
		background-color: rgba(6, 8, 15, 0);
		backdrop-filter: blur(0px);
		-webkit-backdrop-filter: blur(0px);
		transition:
			background-color 0.32s ease,
			backdrop-filter 0.32s ease,
			-webkit-backdrop-filter 0.32s ease;
	}

	.star-apply-sheet {
		position: relative;
		width: min(95vw, 1440px);
		height: auto;
		max-height: 92dvh;
		display: flex;
		flex-direction: column;
		transform-style: preserve-3d;
		will-change: transform;
		transform: translate3d(var(--apply-dx, 0px), var(--apply-dy, 0px), 0)
			perspective(1800px)
			rotateY(180deg)
			scale(var(--apply-sx, 0.14), var(--apply-sy, 0.06));
	}

	.star-apply-sheet.is-opening-start {
		transition: none;
		transform: translate3d(var(--apply-dx, 0px), var(--apply-dy, 0px), 0)
			perspective(1800px)
			rotateY(180deg)
			scale(var(--apply-sx, 0.14), var(--apply-sy, 0.06));
	}

	.star-apply-sheet.is-open {
		transform: translate3d(0, 0, 0)
			perspective(1800px)
			rotateY(0deg)
			scale(1, 1);
		transition: transform 0.62s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.star-apply-sheet.is-closing {
		transform: translate3d(var(--apply-dx, 0px), var(--apply-dy, 0px), 0)
			perspective(1800px)
			rotateY(180deg)
			scale(var(--apply-sx, 0.14), var(--apply-sy, 0.06));
		transition: transform 0.52s cubic-bezier(0.32, 0.72, 0, 1);
	}

	.star-apply-btn-face {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: calc(0.65rem / var(--apply-sx, 0.14)) / calc(0.65rem / var(--apply-sy, 0.06));
		border-style: solid;
		border-width: calc(1px / var(--apply-sy, 0.06)) calc(1px / var(--apply-sx, 0.14));
		border-color: #ee7c37;
		background: #ee7c37;
		color: #ffffff;
		box-sizing: border-box;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		transform: rotateY(180deg);
		overflow: hidden;
		pointer-events: none;
	}

	/* When closing, match the exact non-hovered resting state of .star-hud-btn-accent */
	.star-apply-sheet.is-closing .star-apply-btn-face {
		background: rgba(238, 124, 55, 0.2);
		border-color: rgba(238, 124, 55, 0.45);
		color: #ffd5b8;
	}

	/* Render text natively at high-res (1/sy) and only downscale X aspect ratio -> razor-sharp, zero GPU upscale blur */
	.star-apply-btn-face-label {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: calc(0.4rem / var(--apply-sy, 0.06));
		font-size: calc(0.76rem / var(--apply-sy, 0.06));
		font-weight: 500;
		line-height: 1;
		white-space: nowrap;
		transform: scaleX(calc(var(--apply-sy, 0.06) / var(--apply-sx, 0.14)));
	}

	.star-apply-btn-face-icon {
		width: calc(0.875rem / var(--apply-sy, 0.06));
		height: calc(0.875rem / var(--apply-sy, 0.06));
		flex-shrink: 0;
	}

	.star-apply-page-face {
		position: relative;
		width: 100%;
		height: auto;
		max-height: 92dvh;
		display: flex;
		flex-direction: column;
		border-radius: 1.25rem;
		border: 1px solid var(--border-strong);
		background-color: var(--bg);
		box-shadow:
			0 28px 80px -16px rgba(0, 0, 0, 0.65),
			0 0 0 1px rgba(255, 255, 255, 0.04);
		overflow: hidden;
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		transform: rotateY(0deg);
	}

	.star-apply-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid var(--border);
		background-color: var(--surface);
		flex-shrink: 0;
	}

	@media (min-width: 640px) {
		.star-apply-header {
			padding: 1.35rem 2.25rem;
		}
	}

	.star-apply-close {
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 9999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: var(--ink-secondary);
		background-color: var(--bg-subtle);
		border: 1px solid var(--border);
		cursor: pointer;
		flex-shrink: 0;
		transition:
			color 0.16s ease,
			background-color 0.16s ease,
			border-color 0.16s ease,
			transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
	}

	.star-apply-close:hover {
		color: var(--accent);
		background-color: var(--accent-soft);
		border-color: var(--accent-border);
		transform: rotate(90deg);
	}

	.star-apply-close:active {
		transform: rotate(90deg) scale(0.92);
	}

	.star-apply-body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 1.25rem;
	}

	@media (min-width: 640px) {
		.star-apply-body {
			padding: 2.25rem;
		}
	}

	/* HUD Title & Description Default (Dark) */
	.star-hud-title {
		color: #ffffff;
	}

	.star-hud-desc {
		color: rgba(255, 255, 255, 0.6);
	}

	/* ============================================================================
	 * Daylight Celestial Map Theme (Light Mode: html:not(.dark))
	 * Warm Rice-Paper Sky + Watercolor Nebula + Frosted Ceramic Business Cards
	 * ========================================================================== */
	:global(html:not(.dark)) .star-cosmos {
		background:
			radial-gradient(ellipse 85% 58% at 50% 0%, #fffdf9 0%, #f6f0e8 54%, #ede5da 100%);
	}

	:global(html:not(.dark)) .star-nebula {
		background-image:
			radial-gradient(ellipse 32% 30% at 28% 32%, rgba(238, 124, 55, 0.14), transparent 72%),
			radial-gradient(ellipse 30% 28% at 74% 30%, rgba(47, 150, 128, 0.12), transparent 72%),
			radial-gradient(ellipse 36% 30% at 52% 74%, rgba(74, 130, 175, 0.12), transparent 75%);
	}

	:global(html:not(.dark)) .star-nebula-deep {
		background-image:
			radial-gradient(ellipse 26% 24% at 68% 62%, rgba(217, 149, 38, 0.1), transparent 70%),
			radial-gradient(ellipse 28% 24% at 32% 68%, rgba(217, 90, 105, 0.08), transparent 70%);
	}

	:global(html:not(.dark)) .star-hud-title {
		color: #1c1917;
	}

	:global(html:not(.dark)) .star-hud-desc {
		color: #6b6259;
	}

	:global(html:not(.dark)) .star-hud-pill {
		color: #544d47;
		background: rgba(255, 255, 255, 0.78);
		border-color: rgba(28, 25, 23, 0.11);
		box-shadow: 0 2px 10px -4px rgba(28, 25, 23, 0.08);
	}

	:global(html:not(.dark)) .star-hud-pill:hover {
		color: #c95d1c;
		border-color: rgba(223, 108, 39, 0.42);
		background: rgba(238, 124, 55, 0.12);
	}

	:global(html:not(.dark)) .star-hud-pill.is-active {
		color: #ffffff;
		background: #df6c27;
		border-color: #df6c27;
		box-shadow: 0 4px 14px -4px rgba(223, 108, 39, 0.48);
	}

	:global(html:not(.dark)) .star-hud-btn {
		color: #3d3732;
		background: rgba(255, 255, 255, 0.8);
		border-color: rgba(28, 25, 23, 0.12);
		box-shadow: 0 2px 10px -4px rgba(28, 25, 23, 0.08);
	}

	:global(html:not(.dark)) .star-hud-btn:hover {
		color: #1c1917;
		background: rgba(255, 255, 255, 0.96);
		border-color: rgba(28, 25, 23, 0.22);
	}

	:global(html:not(.dark)) .star-hud-btn-accent {
		background: rgba(223, 108, 39, 0.13);
		border-color: rgba(223, 108, 39, 0.36);
		color: #c95d1c;
	}

	:global(html:not(.dark)) .star-hud-btn-accent:hover {
		background: #df6c27;
		border-color: #df6c27;
		color: #ffffff;
	}

	:global(html:not(.dark)) .star-apply-btn-face {
		border-color: #df6c27;
		background: #df6c27;
		color: #ffffff;
	}

	:global(html:not(.dark)) .star-apply-sheet.is-closing .star-apply-btn-face {
		background: rgba(223, 108, 39, 0.13);
		border-color: rgba(223, 108, 39, 0.36);
		color: #c95d1c;
	}

	:global(html:not(.dark)) .star-apply-backdrop.is-open {
		background-color: rgba(28, 25, 23, 0.36);
	}

	:global(html:not(.dark)) .star-apply-page-face {
		box-shadow:
			0 24px 64px -18px rgba(28, 25, 23, 0.24),
			0 0 0 1px rgba(28, 25, 23, 0.06);
	}

	:global(html:not(.dark)) .star-zoom-dock {
		background: rgba(255, 255, 255, 0.84);
		border-color: rgba(28, 25, 23, 0.12);
		box-shadow: 0 8px 24px -10px rgba(28, 25, 23, 0.18);
	}

	:global(html:not(.dark)) .star-zoom-btn {
		color: #544d47;
	}

	:global(html:not(.dark)) .star-zoom-btn:hover:not(:disabled) {
		color: #1c1917;
		background: rgba(28, 25, 23, 0.07);
	}

	:global(html:not(.dark)) .star-zoom-value {
		color: #3d3732;
	}

	:global(html:not(.dark)) .star-zoom-value:hover {
		color: #1c1917;
		background: rgba(28, 25, 23, 0.07);
	}

	/* Ceramic Fine-Paper Friend Cards in Light Mode */
	:global(html:not(.dark)) .star-card-surface {
		background: linear-gradient(
			142deg,
			rgba(255, 255, 255, 0.96) 0%,
			rgba(251, 248, 243, 0.98) 58%,
			rgba(246, 240, 233, 0.99) 100%
		);
		border-color: rgba(28, 25, 23, 0.11);
		box-shadow:
			0 1em 2.35em -0.65em rgba(28, 25, 23, 0.16),
			0 0 1.45em -0.35em color-mix(in srgb, var(--card-accent, #df6c27) 26%, transparent),
			inset 0 1px 0 rgba(255, 255, 255, 0.96);
	}

	:global(html:not(.dark)) .star-drift-card:hover,
	:global(html:not(.dark)) .star-grid-slot:hover .star-grid-card {
		border-color: color-mix(in srgb, var(--card-accent, #df6c27) 75%, #1c1917 15%);
		box-shadow:
			0 1.25em 2.75em -0.55em rgba(28, 25, 23, 0.22),
			0 0 1.85em -0.25em color-mix(in srgb, var(--card-accent, #df6c27) 36%, transparent),
			inset 0 1px 0 #ffffff;
	}

	:global(html:not(.dark)) .star-card-avatar {
		background: rgba(28, 25, 23, 0.05);
		box-shadow:
			0 0 0 1.5px color-mix(in srgb, var(--card-accent, #df6c27) 58%, transparent),
			0 0.38em 1em -0.25em rgba(28, 25, 23, 0.18);
	}

	:global(html:not(.dark)) .star-3d-flight .star-card-avatar {
		box-shadow:
			0 0 0 3px color-mix(in srgb, var(--card-accent, #df6c27) 58%, transparent),
			0 0.4em 1.1em -0.25em rgba(28, 25, 23, 0.22);
	}

	:global(html:not(.dark)) .star-card-title {
		color: #1c1917;
	}

	:global(html:not(.dark)) .star-card-footer {
		border-top-color: rgba(28, 25, 23, 0.09);
	}

	:global(html:not(.dark)) .star-card-url-label {
		color: rgba(28, 25, 23, 0.46);
	}

	:global(html:not(.dark)) .star-card-url {
		color: rgba(28, 25, 23, 0.78);
	}

	:global(html:not(.dark)) .star-card-back-url {
		color: rgba(28, 25, 23, 0.56);
	}

	:global(html:not(.dark)) .star-card-tag {
		background: color-mix(in srgb, var(--card-accent, #df6c27) 13%, transparent);
		color: color-mix(in srgb, var(--card-accent, #df6c27) 74%, #1c1917 26%);
		border-color: color-mix(in srgb, var(--card-accent, #df6c27) 34%, transparent);
	}

	:global(html:not(.dark)) .star-3d-grid-bg {
		opacity: 0.22;
		background-image: radial-gradient(rgba(28, 25, 23, 0.24) 1px, transparent 1px);
	}

	:global(html:not(.dark)) .star-corner {
		border-color: rgba(28, 25, 23, 0.18);
	}

	:global(html:not(.dark)) .star-backdrop-veil {
		background-color: rgba(28, 25, 23, 0.34);
	}

	:global(html:not(.dark)) .star-3d-slice {
		background: linear-gradient(145deg, #ebe4da 0%, #dcd3c6 100%);
	}

	:global(html:not(.dark)) .star-3d-slice.is-mid {
		background: linear-gradient(145deg, #f3ede5 0%, #e4dbd0 100%);
	}

	:global(html:not(.dark)) .star-3d-slice.is-glow {
		background: color-mix(in srgb, var(--card-accent, #df6c27) 44%, #e8e0d5);
	}

	:global(html:not(.dark)) .star-3d-back {
		background: linear-gradient(
			145deg,
			rgba(255, 253, 250, 0.98) 0%,
			rgba(246, 240, 233, 0.99) 100%
		);
	}

	:global(html:not(.dark)) .star-back-orbit {
		opacity: 0.22;
	}

	:global(html:not(.dark)) .star-back-title {
		color: rgba(28, 25, 23, 0.82);
	}

	:global(html:not(.dark)) .star-back-label {
		color: color-mix(in srgb, var(--card-accent, #df6c27) 78%, #1c1917 22%);
	}

	:global(html:not(.dark)) .star-back-desc {
		color: rgba(28, 25, 23, 0.88);
	}

	:global(html:not(.dark)) .star-3d-glare {
		background: radial-gradient(
			circle at var(--glare-x, 50%) var(--glare-y, 35%),
			rgba(255, 255, 255, 0.52) 0%,
			color-mix(in srgb, var(--card-accent, #df6c27) 14%, transparent) 28%,
			transparent 64%
		);
		mix-blend-mode: normal;
	}
</style>
