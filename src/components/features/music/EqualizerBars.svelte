<script lang="ts">
	export let paused = false;
	export let containerClass = "h-3.5 w-3.5 gap-[2px]";
</script>

<span class={`flex items-end justify-center ${containerClass}`} aria-hidden="true">
	<span class="tea-eq-bar tea-eq-1" class:is-paused={paused}></span>
	<span class="tea-eq-bar tea-eq-2" class:is-paused={paused}></span>
	<span class="tea-eq-bar tea-eq-3" class:is-paused={paused}></span>
</span>

<style>
	@keyframes eqScale {
		0%,
		100% {
			transform: scaleY(0.28);
		}
		50% {
			transform: scaleY(1);
		}
	}

	.tea-eq-bar {
		width: 2px;
		height: 100%;
		border-radius: 9999px;
		background-color: var(--accent);
		transform-origin: bottom;
		will-change: transform;
	}

	.tea-eq-1 {
		animation: eqScale 0.72s ease-in-out -0.1s infinite;
	}

	.tea-eq-2 {
		animation: eqScale 0.58s ease-in-out -0.35s infinite;
	}

	.tea-eq-3 {
		animation: eqScale 0.84s ease-in-out -0.6s infinite;
	}

	.tea-eq-bar.is-paused {
		animation-play-state: paused;
	}

	@media (prefers-reduced-motion: reduce) {
		.tea-eq-bar {
			animation: none !important;
		}
	}
</style>
