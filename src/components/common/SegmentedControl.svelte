<script lang="ts" generics="Value extends string">
	interface Props {
		label: string;
		options: readonly { id: Value; label: string; name?: string }[];
		value: Value;
		class?: string;
	}

	let { label, options, value = $bindable(), class: className = "" }: Props = $props();

	const groupName = $props.id();
	const selectedIndex = $derived(options.findIndex((option) => option.id === value));
</script>

<fieldset class="segmented-control {className}">
	<legend class="sr-only">{label}</legend>
	<div class="segments" style:--segment-count={options.length}>
		{#if selectedIndex >= 0}
			<span class="indicator" aria-hidden="true" style:--selected-index={selectedIndex}></span>
		{/if}
		{#each options as option (option.id)}
			<label title={option.name}>
				<input
					class="sr-only"
					type="radio"
					name={groupName}
					value={option.id}
					aria-label={option.name}
					bind:group={value}
				/>
				<span class="segment-label">{option.label}</span>
			</label>
		{/each}
	</div>
</fieldset>

<style>
	.segmented-control {
		display: inline-grid;
		min-width: 0;
		max-width: 100%;
		padding: 0.2rem;
		border: 1px solid var(--border);
		border-radius: 0.65rem;
		background: var(--bg-subtle);
	}

	.segments {
		position: relative;
		display: grid;
		grid-template-columns: repeat(var(--segment-count), minmax(0, 1fr));
		--segment-direction: 1;
	}

	.segments:dir(rtl) {
		--segment-direction: -1;
	}

	.indicator {
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		width: calc(100% / var(--segment-count));
		border: 1px solid var(--accent-border);
		border-radius: 0.45rem;
		background: var(--accent-soft);
		pointer-events: none;
		transform: translateX(calc(var(--selected-index) * var(--segment-direction) * 100%));
		transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	label {
		min-width: 0;
	}

	.segment-label {
		position: relative;
		display: grid;
		min-height: 2rem;
		place-items: center;
		padding: 0.25rem 0.5rem;
		border-radius: 0.45rem;
		color: var(--ink-secondary);
		font-size: 0.875rem;
		font-weight: 600;
		text-align: center;
		white-space: nowrap;
		cursor: pointer;
		transition: color 180ms ease, background-color 180ms ease;
	}

	input:checked + .segment-label {
		color: var(--accent);
	}

	@media (hover: hover) {
		label:hover input:not(:checked) + .segment-label {
			background-color: var(--surface);
			color: var(--ink);
		}
	}

	@media (max-width: 400px) {
		.segment-label {
			padding-inline: 0.25rem;
			font-size: 0.8125rem;
		}
	}

	input:focus-visible + .segment-label {
		outline: 2px solid var(--accent-vivid);
		outline-offset: -2px;
	}

	@media (prefers-reduced-motion: reduce) {
		.indicator,
		.segment-label {
			transition: none;
		}
	}
</style>
