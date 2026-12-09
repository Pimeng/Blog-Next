<script lang="ts">
	import { flip } from "svelte/animate";
	import { cubicOut } from "svelte/easing";
	import { scale } from "svelte/transition";
	import FriendCardFaceContent from "./FriendCardFaceContent.svelte";
	import { getFriendAccent } from "./helpers";
	import type { StarFriend } from "./types";

	export let friends: readonly StarFriend[] = [];
	export let filteredIndices: number[] = [];
	export let isGathering = false;
	export let pickedIndex: number | null = null;
	export let onPickCard: (index: number, sourceEl: HTMLElement) => void;
</script>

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
				on:click={(e) => onPickCard(idx, e.currentTarget)}
				style="
					--card-accent: {acc.main};
					--card-accent-soft: {acc.soft};
					visibility: {pickedIndex === idx ? 'hidden' : 'visible'};
				"
				class="star-grid-slot group text-left"
				aria-label={`拾起 ${friend.title} 的星际名片`}
			>
				<div class="star-grid-card star-card-surface">
					<FriendCardFaceContent {friend} />
				</div>
			</button>
		{/each}
	</div>
</div>

<style>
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

	:global(html:not(.dark)) .star-grid-slot:hover .star-grid-card {
		border-color: color-mix(in srgb, var(--card-accent, #df6c27) 75%, #1c1917 15%);
		box-shadow:
			0 1.25em 2.75em -0.55em rgba(28, 25, 23, 0.22),
			0 0 1.85em -0.25em color-mix(in srgb, var(--card-accent, #df6c27) 36%, transparent),
			inset 0 1px 0 #ffffff;
	}
</style>
