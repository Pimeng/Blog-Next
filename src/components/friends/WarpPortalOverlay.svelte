<script lang="ts">
	import { portalToBody } from "./helpers";
	import type { WarpPortalState } from "./types";
	import { WARP_STREAKS } from "./types";
	import { isReturningPhase } from "./warp-storage";

	export let warpPortal: WarpPortalState;
	export let onCancel: () => void;
	export let onLaunch: () => void;
</script>

<!-- Interstellar Friend Visit Warp Overlay -->
<div
	use:portalToBody
	class="star-warp-portal"
	class:is-expanded={warpPortal.phase === "warming" || warpPortal.phase === "warping" || warpPortal.phase === "returning" || warpPortal.phase === "returning-converge"}
	class:is-warming={warpPortal.phase === "warming"}
	class:is-warping={warpPortal.phase === "warping"}
	class:is-canceling={warpPortal.phase === "canceling"}
	class:is-returning={warpPortal.phase === "returning"}
	class:is-returning-converge={warpPortal.phase === "returning-converge"}
	class:is-returning-close={warpPortal.phase === "returning-close"}
	class:is-returning-flow={isReturningPhase(warpPortal.phase)}
	class:is-return-flash={warpPortal.phase === "returning-converge" && !(warpPortal.syncOffsetMs && warpPortal.syncOffsetMs > 0)}
	style="
		--warp-accent: {warpPortal.accent};
		--warp-x: {warpPortal.originX}px;
		--warp-y: {warpPortal.originY}px;
		--warp-r: {warpPortal.maxRadius}px;
		--warp-sync-offset: -{warpPortal.syncOffsetMs ?? 0}ms;
	"
	role="dialog"
	aria-modal="true"
	aria-label={isReturningPhase(warpPortal.phase)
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
					--streak-delay-out: {streak.delayOut}ms;
					--streak-dur-out: {streak.durationOut}ms;
					--streak-delay-in: {streak.delayIn}ms;
					--streak-dur-in: {streak.durationIn}ms;
					--streak-len: {streak.len}px;
					--streak-thick: {streak.thickness}px;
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
			{isReturningPhase(warpPortal.phase) ? "WELCOME BACK" : "WARP DESTINATION"}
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
				on:click={onCancel}
			>
				取消
			</button>
			<button
				type="button"
				class="star-warp-action-btn star-warp-action-primary"
				on:click={onLaunch}
			>
				立即起飞 →
			</button>
		</div>
	{/if}

	<div class="star-warp-flash" aria-hidden="true"></div>
</div>

<style>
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

	.star-warp-portal.is-returning-flow .star-warp-streaks {
		opacity: 1;
		transition: none;
	}

	.star-warp-portal.is-returning-flow .star-warp-streak {
		background: linear-gradient(90deg, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0) 100%);
		animation: star-warp-converge var(--streak-dur-in, 620ms) cubic-bezier(0.16, 0.78, 0.32, 1) calc(var(--streak-delay-in, 0ms) + var(--warp-sync-offset, 0ms)) infinite;
	}

	@keyframes star-warp-converge {
		0% {
			opacity: 0;
			transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-shoot, 58vmax)) scaleX(2.1);
		}
		18% {
			opacity: 0.9;
		}
		72% {
			opacity: 0.78;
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

	.star-warp-portal.is-return-flash .star-warp-flash {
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
		opacity: 0;
		transition: opacity 0.26s ease;
	}

	.star-warp-portal.is-warming .star-warp-streaks {
		opacity: 0.42;
	}

	.star-warp-portal.is-warping .star-warp-streaks {
		opacity: 1;
	}

	.star-warp-portal.is-canceling .star-warp-streaks {
		opacity: 0;
		transition: opacity 0.14s ease;
	}

	.star-warp-streak {
		position: absolute;
		left: 50%;
		top: 50%;
		width: var(--streak-len, 80px);
		height: var(--streak-thick, 2px);
		border-radius: 9999px;
		background: linear-gradient(90deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.92) 100%);
		transform-origin: left center;
		transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-offset, 50px)) scaleX(0.2);
		opacity: 0;
		will-change: transform, opacity;
	}

	.star-warp-portal.is-warming .star-warp-streak,
	.star-warp-portal.is-warping .star-warp-streak {
		animation: star-warp-shoot var(--streak-dur-out, 540ms) cubic-bezier(0.55, 0.05, 0.85, 0.25) var(--streak-delay-out, 0ms) infinite;
	}

	@keyframes star-warp-shoot {
		0% {
			opacity: 0;
			transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-offset, 44px)) scaleX(0.2);
		}
		20% {
			opacity: 0.92;
		}
		82% {
			opacity: 0.85;
		}
		100% {
			opacity: 0;
			transform: rotate(var(--streak-angle, 0deg)) translateX(var(--streak-shoot, 58vmax)) scaleX(3.0);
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
	}

	.star-warp-portal.is-warping .star-warp-flash {
		background: radial-gradient(
			circle at 50% 50%,
			rgba(255, 255, 255, 0.88) 0%,
			rgba(255, 255, 255, 0.36) 40%,
			rgba(255, 255, 255, 0) 76%
		);
		animation: star-warp-launch-flash 0.55s ease-out forwards;
	}

	@keyframes star-warp-launch-flash {
		0% {
			opacity: 0;
		}
		38% {
			opacity: 0.82;
		}
		100% {
			opacity: 0.26;
		}
	}
</style>
