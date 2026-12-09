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

export interface McExplosionSprite {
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
	delay: number;
	len: number;
	offset: number;
	edgeDist: string;
	shootDist: string;
}

export interface ThicknessSlice {
	readonly z: number;
	readonly tone: "edge" | "mid" | "glow" | "core";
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

export const WARP_STREAKS: readonly WarpStreak[] = Array.from(
	{ length: 36 },
	(_, i) => {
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
	},
);
