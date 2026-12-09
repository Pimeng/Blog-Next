<script lang="ts">
	import EqualizerBars from "./EqualizerBars.svelte";
	import type { Track } from "./music-types";

	export let playlist: Track[] = [];
	export let currentIndex = 0;
	export let isPlaying = false;
	export let open = false;
	export let onSelectTrack: (idx: number) => void;
</script>

<div class="tea-view-enter max-h-60 overflow-y-auto space-y-1 pr-1">
	{#each playlist as song, idx}
		<button
			type="button"
			on:click={() => onSelectTrack(idx)}
			tabindex={open ? 0 : -1}
			class="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-[background-color,color,transform] duration-150 active:scale-[0.99] cursor-pointer"
			class:bg-[var(--accent-soft)]={idx === currentIndex}
			class:text-[var(--accent)]={idx === currentIndex}
			class:hover:bg-[var(--bg-subtle)]={idx !== currentIndex}
		>
			<span class="flex items-center gap-2 min-w-0">
				{#if idx === currentIndex && isPlaying}
					<EqualizerBars containerClass="h-2.5 w-2.5 gap-[1.5px] shrink-0" />
				{/if}
				<span class="truncate font-medium">{song.name}</span>
			</span>
			<span class="shrink-0 text-[0.7rem] text-[var(--ink-muted)] max-w-[90px] truncate">
				{song.artist}
			</span>
		</button>
	{/each}
</div>

<style>
	@keyframes teaMusicViewIn {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	.tea-view-enter {
		animation: teaMusicViewIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	@media (prefers-reduced-motion: reduce) {
		.tea-view-enter {
			animation: none !important;
		}
	}
</style>
