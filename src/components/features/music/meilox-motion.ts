// Exact physics & timing formulas ported from MeiloX (AppleMusicPlaybackMotion, PlayerKaraokeLineText, LyricWaitingDots)

const SYLLABLE_LIFT_PX = 4;
const SYLLABLE_LIFT_SETTLE_MS = 650;
const SYLLABLE_LIFT_OMEGA = 1.3228756555322954; // sqrt(14 - 3.5^2)

const DOT_COUNT = 3;
const FIRST_DOT_DELAY_MS = 1000;
const DOT_FADE_SPACING_MS = 100;
const EXIT_LEAD_MS = 1800;
const EXIT_SCALE_UP_MS = 1000;
const EXIT_FADE_MS = 300;
const EXIT_SCALE_DOWN_MS = 500;
const BREATH_DELAY_MS = 200;
const SLOT_SETTLING_MS = 892;
const SLOT_OMEGA = 4.358898943540674; // sqrt(100 - 9^2)

function clamp01(v: number): number {
	return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

function easeOut(t: number): number {
	const x = clamp01(t);
	return 1 - (1 - x) * (1 - x);
}

function easeIn(t: number): number {
	const x = clamp01(t);
	return x * x;
}

function easeInOut(t: number): number {
	const x = clamp01(t);
	return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
}

/**
 * Exact MeiloX `karaokeLiftOffset`:
 * Unit mass, stiffness 14, damping 7 -> decay 3.5, omega = sqrt(1.75).
 * Returns negative Y offset in px (0 -> -4px).
 */
export function karaokeLiftOffset(progress: number): number {
	if (progress <= 0) return 0;
	if (progress >= 1) return -SYLLABLE_LIFT_PX;
	const seconds = progress * (SYLLABLE_LIFT_SETTLE_MS / 1000);
	const phase = SYLLABLE_LIFT_OMEGA * seconds;
	const remaining =
		Math.exp(-3.5 * seconds) *
		(Math.cos(phase) + (3.5 / SYLLABLE_LIFT_OMEGA) * Math.sin(phase));
	return -SYLLABLE_LIFT_PX * (1 - remaining);
}

/**
 * Sustained long-note luminous bloom (peaks during held syllables >= 0.65s).
 */
export function karaokeGlowIntensity(
	progress: number,
	durationSec: number,
): number {
	if (progress <= 0 || progress >= 1) return 0;
	const envelope = Math.sin(progress * Math.PI);
	const longNoteBoost = durationSec >= 0.65 ? 1 : 0.45;
	return clamp01(envelope * longNoteBoost);
}

function slotSpring(elapsedMs: number): number {
	if (elapsedMs <= 0) return 0;
	if (elapsedMs >= SLOT_SETTLING_MS) return 1;
	const s = elapsedMs / 1000;
	const phase = SLOT_OMEGA * s;
	const remaining =
		Math.exp(-9 * s) * (Math.cos(phase) + (9 / SLOT_OMEGA) * Math.sin(phase));
	return clamp01(1 - remaining);
}

export interface WaitingDotsFrame {
	visible: boolean;
	slotProgress: number; // 0..1 height expansion
	scale: number; // dot radius multiplier (0.2..1.2)
	opacities: [number, number, number];
}

/**
 * Exact MeiloX `LyricWaitingDots.kt` timing sampler driven directly by media clock.
 */
export function sampleWaitingDots(
	startSec: number,
	endSec: number,
	nowSec: number,
): WaitingDotsFrame {
	const duration = Math.max(0, (endSec - startSec) * 1000);
	const elapsed = (nowSec - startSec) * 1000;
	if (duration < 3600 || elapsed <= 0 || elapsed >= duration) {
		return { visible: false, slotProgress: 0, scale: 1, opacities: [0, 0, 0] };
	}

	const exitCue = duration - EXIT_LEAD_MS;
	const dotPeriod = Math.max(1, (exitCue - FIRST_DOT_DELAY_MS) / DOT_COUNT);
	const fadeInDuration = Math.max(1, dotPeriod - DOT_FADE_SPACING_MS);
	const breathCycles = Math.max(1, Math.floor(exitCue / 4000));
	const breathStep = Math.max(1, exitCue / (2 * breathCycles));
	const breathDuration = Math.max(1, breathStep - 2 * BREATH_DELAY_MS);

	const collapseElapsed = elapsed - (exitCue + EXIT_SCALE_UP_MS + EXIT_FADE_MS);
	const slotProgress =
		collapseElapsed > 0 ? 1 - slotSpring(collapseElapsed) : slotSpring(elapsed);

	if (elapsed < FIRST_DOT_DELAY_MS || slotProgress <= 0.01) {
		return {
			visible: slotProgress > 0.01,
			slotProgress,
			scale: 1,
			opacities: [0, 0, 0],
		};
	}

	const exitOpacity =
		1 - easeIn(clamp01((elapsed - exitCue - EXIT_SCALE_UP_MS) / EXIT_FADE_MS));

	const breathScaleAt = (t: number): number => {
		const firstBreath = FIRST_DOT_DELAY_MS + BREATH_DELAY_MS;
		const secondBreath = breathStep + BREATH_DELAY_MS;
		if (t <= secondBreath) {
			return lerp(1, 1.2, easeOut(clamp01((t - firstBreath) / breathDuration)));
		}
		const phase = Math.floor((t - BREATH_DELAY_MS) / breathStep);
		const target = phase % 2 === 0 ? 1.2 : 0.9;
		const start =
			phase === 1
				? lerp(
						1,
						1.2,
						easeOut(clamp01((secondBreath - firstBreath) / breathDuration)),
					)
				: phase % 2 === 0
					? 0.9
					: 1.2;
		const inPhase = t - phase * breathStep - BREATH_DELAY_MS;
		return lerp(start, target, easeOut(clamp01(inPhase / breathDuration)));
	};

	const exitTime = elapsed - exitCue;
	let scale: number;
	if (exitTime <= 0) {
		scale = breathScaleAt(elapsed);
	} else if (exitTime < EXIT_SCALE_UP_MS) {
		scale = lerp(
			breathScaleAt(exitCue),
			1.2,
			easeInOut(clamp01(exitTime / EXIT_SCALE_UP_MS)),
		);
	} else {
		scale = lerp(
			1.2,
			0.2,
			easeIn(clamp01((exitTime - EXIT_SCALE_UP_MS) / EXIT_SCALE_DOWN_MS)),
		);
	}

	const opacities: [number, number, number] = [0, 1, 2].map((idx) => {
		const entry = clamp01(
			(elapsed - FIRST_DOT_DELAY_MS - idx * dotPeriod) / fadeInDuration,
		);
		return entry * exitOpacity;
	}) as [number, number, number];

	return {
		visible: true,
		slotProgress,
		scale,
		opacities,
	};
}

/**
 * Format Apple Music / MeiloX remaining time: `-2:14`
 */
export function formatRemainingTime(
	currentSec: number,
	durationSec: number,
): string {
	if (!Number.isFinite(durationSec) || durationSec <= 0) return "-0:00";
	const rem = Math.max(0, Math.ceil(durationSec - currentSec));
	const m = Math.floor(rem / 60);
	const s = rem % 60;
	return `-${m}:${s < 10 ? "0" : ""}${s}`;
}

export function formatElapsedTime(sec: number): string {
	if (!Number.isFinite(sec) || sec < 0) return "0:00";
	const whole = Math.floor(sec);
	const m = Math.floor(whole / 60);
	const s = whole % 60;
	return `${m}:${s < 10 ? "0" : ""}${s}`;
}

/**
 * Damped Spring Scroller matching MeiloX `LyricRowSpring` (k=100, c=18) and `LyricSelectionSpring` (k=130, c=25).
 */
export class SpringScroller {
	private rafId = 0;
	private velocity = 0;
	private current = 0;
	private target = 0;
	private lastTs = 0;
	private el: HTMLElement | null = null;
	private stiffness = 100;
	private damping = 18;

	animateTo(
		el: HTMLElement,
		targetTop: number,
		mode: "follow" | "select" = "follow",
	): void {
		const clamped = Math.max(
			0,
			Math.min(targetTop, Math.max(0, el.scrollHeight - el.clientHeight)),
		);
		if (this.el !== el) {
			this.current = el.scrollTop;
			this.velocity = 0;
			this.el = el;
		} else if (this.rafId === 0) {
			this.current = el.scrollTop;
			this.velocity = 0;
		}
		this.target = clamped;
		this.stiffness = mode === "select" ? 140 : 100;
		this.damping = mode === "select" ? 24 : 18.5;

		if (this.rafId !== 0) return;
		this.lastTs = performance.now();
		const step = (now: number) => {
			if (!this.el) {
				this.rafId = 0;
				return;
			}
			const dt = Math.min(0.033, Math.max(0.001, (now - this.lastTs) / 1000));
			this.lastTs = now;

			const displacement = this.current - this.target;
			const accel =
				-this.stiffness * displacement - this.damping * this.velocity;
			this.velocity += accel * dt;
			this.current += this.velocity * dt;
			this.el.scrollTop = this.current;

			if (Math.abs(displacement) < 0.5 && Math.abs(this.velocity) < 2) {
				this.el.scrollTop = this.target;
				this.current = this.target;
				this.velocity = 0;
				this.rafId = 0;
				return;
			}
			this.rafId = requestAnimationFrame(step);
		};
		this.rafId = requestAnimationFrame(step);
	}

	stop(): void {
		if (this.rafId !== 0) {
			cancelAnimationFrame(this.rafId);
			this.rafId = 0;
		}
		this.velocity = 0;
	}
}
