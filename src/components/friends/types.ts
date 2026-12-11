export interface StarFriend {
	title: string;
	imgurl: string;
	desc: string;
	siteurl: string;
	tags?: string[];
	accent?: AccentColor;
}

export interface AccentColor {
	main: string;
	soft: string;
}

export interface DriftState {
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

export interface BlastCardOrigin {
	x: number;
	y: number;
}

export interface McExplosionSprite {
	kind: "explosion" | "poof" | "smoke";
	/** 3D offset relative to explosion epicenter (px) */
	x: number;
	y: number;
	z: number;
	vx: number;
	vy: number;
	vz: number;
	/** Base pixel quad size at z = 0 */
	size: number;
	variant: number;
	/** Index into EXPLOSION_TINT_LEVELS / POOF_TINT_LEVELS / SMOKE_TINT_LEVELS */
	tintIdx: number;
	flipX: boolean;
	flipY: boolean;
	/** Discrete 90° quarter-turns (0..3) for crisp pixel variety without blur */
	rot90: 0 | 1 | 2 | 3;
	life: number;
	maxLife: number;
	/** Vanilla Minecraft per-tick (20 TPS) velocity friction multiplier (e.g. 0.90 or 0.96) */
	tickFriction: number;
	/** Vertical acceleration in px/s² (negative = buoyant upward rise) */
	gravityY: number;
}

export interface StarDot {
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

export interface ShootingStar {
	x: number;
	y: number;
	vx: number;
	vy: number;
	len: number;
	life: number;
	maxLife: number;
}

export interface CardAnchor {
	x: number;
	y: number;
	scale: number;
	rotZ: number;
	opacity: number;
}

export interface DragSample {
	t: number;
	vy: number;
	vx: number;
	speedPx: number;
}

export type PickupPhase = "idle" | "entering" | "open" | "closing";
export type TntPhase = "idle" | "priming" | "exploding";
export type ApplyPhase = "idle" | "opening-start" | "open" | "closing";

export type WarpPhase =
	| "expanding"
	| "warming"
	| "warping"
	| "canceling"
	| "returning"
	| "returning-converge"
	| "returning-close";

export interface WarpPortalState {
	friend: StarFriend;
	href: string;
	host: string;
	accent: string;
	originX: number;
	originY: number;
	maxRadius: number;
	phase: WarpPhase;
	statusText: string;
	probeDone: boolean;
	syncOffsetMs?: number;
}

export interface WarpReturnPayload {
	title: string;
	imgurl: string;
	siteurl: string;
	host: string;
	accent: string;
	originX: number;
	originY: number;
	ts?: number;
}

export interface WarpStreak {
	angle: number;
	delayOut: number;
	durationOut: number;
	delayIn: number;
	durationIn: number;
	len: number;
	thickness: number;
	offset: number;
	edgeDist: string;
	shootDist: string;
}

export interface ThicknessSlice {
	readonly z: number;
	readonly tone: "edge" | "mid" | "glow" | "core";
}

export interface TntLaunchOrigin {
	/** Offset X from viewport center (px) */
	startX: number;
	/** Offset Y from viewport center (px) */
	startY: number;
	/** Top clip inset (px) matching the bottom edge of the sticky top navbar */
	clipTop: number;
}

export interface TntVisualState {
	phase: TntPhase;
	flashWhite: boolean;
	scale: number;
	posX: number;
	posY: number;
	rotX: number;
	rotY: number;
	rotZ: number;
	jitterX: number;
	jitterY: number;
	shadowOpacity: number;
	shadowScale: number;
	clipTop: number;
	blastFlashAlpha: number;
	fxHasContent: boolean;
}

export interface CameraRigState {
	camX: number;
	camY: number;
	camTargetX: number;
	camTargetY: number;
	camVelX: number;
	camVelY: number;
	camRigAx: number;
	camRigAy: number;
	camVx: number;
	camVy: number;
	camZoom: number;
	camZoomTarget: number;
	zoomAnchorX: number;
	zoomAnchorY: number;
	camFocusTarget: { x: number; y: number; cardIndex?: number } | null;
}

// Exact matched card aspect ratio (340x168 = 2.0238:1)
export const DRIFT_CARD_W = 340;
export const DRIFT_CARD_H = 168;
export const CARD_ASPECT: number = DRIFT_CARD_W / DRIFT_CARD_H;
export const DRIFT_BASE_SCALE = 0.82;
export const MIN_ZOOM = 0.55;
export const MAX_ZOOM = 2.15;

export const TNT_PRIME_DURATION = 0.92;
export const ENTER_DURATION = 0.44;
export const AUTO_LEVEL_DELAY = 0.26;

export const CARD_THICKNESS_SLICES_DESKTOP: readonly ThicknessSlice[] = [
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
];

export const CARD_THICKNESS_SLICES_MOBILE: readonly ThicknessSlice[] = [
	{ z: -3.5, tone: "edge" },
	{ z: -1.75, tone: "mid" },
	{ z: 0, tone: "core" },
	{ z: 1.75, tone: "mid" },
	{ z: 3.5, tone: "edge" },
];

export const ACCENT_PALETTE: Record<string, AccentColor> = {
	Blog: { main: "#ee7c37", soft: "rgba(238, 124, 55, 0.22)" },
	Homepage: { main: "#52bfa6", soft: "rgba(82, 191, 166, 0.22)" },
	Download: { main: "#74add9", soft: "rgba(116, 173, 217, 0.22)" },
	System: { main: "#e87a86", soft: "rgba(232, 122, 134, 0.22)" },
	Default: { main: "#eab24e", soft: "rgba(234, 178, 78, 0.22)" },
};

export const FALLBACK_ACCENTS: readonly AccentColor[] = [
	{ main: "#ee7c37", soft: "rgba(238, 124, 55, 0.22)" },
	{ main: "#52bfa6", soft: "rgba(82, 191, 166, 0.22)" },
	{ main: "#74add9", soft: "rgba(116, 173, 217, 0.22)" },
	{ main: "#eab24e", soft: "rgba(234, 178, 78, 0.22)" },
	{ main: "#e87a86", soft: "rgba(232, 122, 134, 0.22)" },
];

export const WARP_RETURN_KEY = "tea_friend_warp_return";
export const WARP_RETURN_TTL_MS: number = 15 * 60 * 1000;

const WARP_STREAK_COUNT = 64;
const GOLDEN_RATIO_CONJUGATE = 0.61803398875;

export const WARP_STREAKS: readonly WarpStreak[] = Array.from(
	{ length: WARP_STREAK_COUNT },
	(_, i) => {
		const jitter = ((i * 37) % 11) - 5;
		const angle =
			((((i * 360) / WARP_STREAK_COUNT + jitter) % 360) + 360) % 360;
		const rad = (angle * Math.PI) / 180;
		const cos = Math.max(0.08, Math.abs(Math.cos(rad)));
		const sin = Math.max(0.08, Math.abs(Math.sin(rad)));
		const layer = i % 5;
		const durationOut = 440 + layer * 75;
		const durationIn = 500 + layer * 80;
		const phaseOut = (i * GOLDEN_RATIO_CONJUGATE) % 1;
		const phaseIn = ((i + 17) * GOLDEN_RATIO_CONJUGATE) % 1;
		return {
			angle: Number(angle.toFixed(2)),
			delayOut: -Math.round(phaseOut * durationOut),
			durationOut,
			delayIn: -Math.round(phaseIn * durationIn),
			durationIn,
			len: 54 + (i % 5) * 22,
			thickness: Number((1.5 + (i % 3) * 0.45).toFixed(2)),
			offset: 36 + (i % 4) * 14,
			edgeDist: `calc(min(${(48 / cos).toFixed(2)}vw, ${(48 / sin).toFixed(2)}vh) - ${42 + (i % 3) * 18}px)`,
			shootDist: `calc(min(${(58 / cos).toFixed(2)}vw, ${(58 / sin).toFixed(2)}vh))`,
		};
	},
);
