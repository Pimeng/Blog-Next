<script lang="ts">
	import { tick } from "svelte";

	interface Props {
		/** Dates use YYYY-MM-DD and represent calendar days without a time zone. */
		value?: string;
		min?: string;
		max?: string;
		label?: string;
		placeholder?: string;
		markedDates?: ReadonlySet<string>;
		markedDateLabel?: string;
		onselect: (date: string) => void;
	}

	let {
		value = "",
		min,
		max,
		label = "日期",
		placeholder = "选择日期",
		markedDates,
		markedDateLabel = "已标记",
		onselect,
	}: Props = $props();

	const panelId = $props.id();
	const weekdays = ["一", "二", "三", "四", "五", "六", "日"];
	const dayOffsets: Record<string, number | undefined> = {
		ArrowLeft: -1,
		ArrowRight: 1,
		ArrowUp: -7,
		ArrowDown: 7,
	};

	let expanded = $state(false);
	let activeDate = $state("");
	let root: HTMLDivElement;
	let trigger: HTMLButtonElement;
	let panel = $state<HTMLDivElement>();

	const month = $derived(activeDate.slice(0, 7));
	const days = $derived(month ? monthDays(month) : []);
	const displayValue = $derived(value ? value.split("-").map(Number).join(" / ") : placeholder);
	const atFirstMonth = $derived(min !== undefined && month <= min.slice(0, 7));
	const atLastMonth = $derived(max !== undefined && month >= max.slice(0, 7));

	function isoDate(date: Date) {
		return date.toISOString().slice(0, 10);
	}

	function parseDate(date: string) {
		return new Date(`${date}T00:00:00Z`);
	}

	function monthDays(month: string) {
		const first = parseDate(`${month}-01`);
		const offset = (first.getUTCDay() + 6) % 7;
		const last = new Date(first);
		last.setUTCMonth(last.getUTCMonth() + 1, 0);
		return Array.from({ length: offset + last.getUTCDate() }, (_, index) => {
			const day = index - offset + 1;
			return { day, date: `${month}-${String(day).padStart(2, "0")}` };
		});
	}

	function clampDate(date: string) {
		if (min && date < min) return min;
		if (max && date > max) return max;
		return date;
	}

	function shiftMonth(date: string, offset: number) {
		const next = parseDate(date);
		const day = next.getUTCDate();
		next.setUTCMonth(next.getUTCMonth() + offset, 1);
		const last = new Date(next);
		last.setUTCMonth(last.getUTCMonth() + 1, 0);
		next.setUTCDate(Math.min(day, last.getUTCDate()));
		return isoDate(next);
	}

	async function focusDay() {
		await tick();
		panel?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({ preventScroll: true });
	}

	function close(restoreFocus = false) {
		expanded = false;
		if (restoreFocus) trigger.focus();
	}

	function toggle() {
		if (expanded) {
			close();
			return;
		}

		const today = new Date();
		const localDay = isoDate(new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())));
		activeDate = clampDate(value || localDay);
		expanded = true;
		void focusDay();
	}

	function moveMonth(offset: number) {
		if (offset < 0 ? atFirstMonth : atLastMonth) return;
		activeDate = clampDate(shiftMonth(activeDate, offset));
	}

	function handleDayKey(event: KeyboardEvent) {
		const day = parseDate(activeDate);
		const offset = dayOffsets[event.key];
		if (offset !== undefined) {
			day.setUTCDate(day.getUTCDate() + offset);
			activeDate = clampDate(isoDate(day));
		} else if (event.key === "Home" || event.key === "End") {
			const weekday = (day.getUTCDay() + 6) % 7;
			day.setUTCDate(day.getUTCDate() - weekday + (event.key === "End" ? 6 : 0));
			activeDate = clampDate(isoDate(day));
		} else if (event.key === "PageUp" || event.key === "PageDown") {
			moveMonth(event.key === "PageUp" ? -1 : 1);
		} else {
			return;
		}

		event.preventDefault();
		void focusDay();
	}

	function handleEscape(event: KeyboardEvent) {
		if (expanded && event.key === "Escape" && event.target instanceof Node && root.contains(event.target)) {
			event.preventDefault();
			event.stopPropagation();
			close(true);
		}
	}

	function handleFocusOut(event: FocusEvent) {
		if (expanded && event.relatedTarget instanceof Node && !root.contains(event.relatedTarget)) close();
	}

	function handleOutsidePointer(event: PointerEvent) {
		if (expanded && event.target instanceof Node && !root.contains(event.target)) close();
	}

	function selectDate(date: string) {
		onselect(date);
		close(true);
	}
</script>

<svelte:window onpointerdown={handleOutsidePointer} onkeydown={handleEscape} />

<div
	class="date-picker"
	role="group"
	aria-label={label}
	bind:this={root}
	onfocusout={handleFocusOut}
>
	<button
		class="date-trigger"
		type="button"
		bind:this={trigger}
		aria-label={`${label}：${displayValue}`}
		aria-expanded={expanded}
		aria-controls={expanded ? panelId : undefined}
		onclick={toggle}
	>
		<span>{displayValue}</span>
		<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
			<rect x="4" y="5" width="16" height="15" rx="2" />
			<path d="M8 3v4m8-4v4M4 9h16m-12 4h.01m4 0h.01m4 0h.01m-8 3h.01m4 0h.01m4 0h.01" stroke-width="1.8" />
		</svg>
	</button>

	{#if expanded}
		<div class="calendar" id={panelId} bind:this={panel}>
			<div class="month-heading">
				<button class="month-arrow previous" type="button" aria-label="上个月" aria-disabled={atFirstMonth} onclick={() => moveMonth(-1)}></button>
				<span aria-live="polite">{Number(month.slice(0, 4))}年{Number(month.slice(5))}月</span>
				<button class="month-arrow" type="button" aria-label="下个月" aria-disabled={atLastMonth} onclick={() => moveMonth(1)}></button>
			</div>
			<div class="calendar-grid">
				{#each weekdays as weekday (weekday)}
					<span class="weekday" aria-hidden="true">{weekday}</span>
				{/each}
				{#each days as { day, date } (date)}
					{#if day < 1}
						<span aria-hidden="true"></span>
					{:else}
						{@const marked = markedDates?.has(date) ?? false}
						<button
							class="calendar-day"
							class:marked
							type="button"
							disabled={date !== clampDate(date)}
							tabindex={date === activeDate ? 0 : -1}
							aria-label={`${month.slice(0, 4)}年${Number(month.slice(5))}月${day}日${marked ? `，${markedDateLabel}` : ""}`}
							aria-pressed={date === value}
							onclick={() => selectDate(date)}
							onkeydown={handleDayKey}
						>{day}</button>
					{/if}
				{/each}
			</div>
		</div>
	{/if}
</div>

<style>
	.date-picker {
		position: relative;
		font-size: 0.875rem;
	}

	.date-trigger {
		display: flex;
		width: 100%;
		min-height: 2.375rem;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.4rem 0.75rem;
		border: 1px solid var(--border-strong);
		border-radius: 0.625rem;
		background: var(--surface);
		color: var(--ink);
		cursor: pointer;
	}

	.date-trigger svg {
		color: var(--ink-secondary);
	}

	.date-trigger:hover,
	.date-trigger:focus-visible,
	.date-trigger[aria-expanded="true"] {
		border-color: var(--accent-vivid);
	}

	.date-trigger:focus-visible,
	.date-trigger[aria-expanded="true"] {
		outline: 2px solid var(--accent-vivid);
		outline-offset: 1px;
	}

	.calendar {
		position: absolute;
		z-index: 5;
		inset-block-start: calc(100% + 0.4rem);
		inset-inline-end: 0;
		width: min(17.375rem, calc(100vw - 3.5rem));
		padding: 0.75rem;
		border: 1px solid var(--border-strong);
		border-radius: 0.875rem;
		background: var(--surface);
		box-shadow: 0 10px 26px rgb(0 0 0 / 15%);
		color: var(--ink);
	}

	.month-heading {
		display: grid;
		grid-template-columns: 2.25rem 1fr 2.25rem;
		align-items: center;
		margin-bottom: 0.35rem;
		text-align: center;
		font-weight: 600;
	}

	.month-arrow,
	.calendar-day {
		display: grid;
		aspect-ratio: 1;
		place-items: center;
		border-radius: 50%;
		cursor: pointer;
	}

	.month-arrow::before {
		width: 0.4rem;
		height: 0.4rem;
		border-block-start: 1.5px solid;
		border-inline-end: 1.5px solid;
		content: "";
		transform: rotate(45deg);
	}

	.month-arrow.previous::before {
		transform: rotate(-135deg);
	}

	.month-arrow[aria-disabled="false"]:hover,
	.calendar-day:enabled:hover {
		background: var(--accent-soft-hover);
	}

	.month-arrow:focus-visible,
	.calendar-day:focus-visible {
		outline: 2px solid var(--accent-vivid);
		outline-offset: -2px;
	}

	.month-arrow[aria-disabled="true"],
	.calendar-day:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.calendar-grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		row-gap: 0.125rem;
		text-align: center;
	}

	.weekday {
		padding-block: 0.55rem;
		color: var(--ink-secondary);
		font-size: 0.8125rem;
	}

	.calendar-day[aria-pressed="true"],
	.calendar-day[aria-pressed="true"]:hover {
		background: var(--accent-vivid);
		color: light-dark(var(--ink), var(--surface));
		font-weight: 700;
	}

	.calendar-day[aria-pressed="true"]:focus-visible {
		outline-color: currentColor;
	}

	.calendar-day {
		position: relative;
	}

	.calendar-day.marked::after {
		position: absolute;
		inset: 3px;
		border: 1px dashed var(--accent-vivid);
		border-radius: 50%;
		pointer-events: none;
		content: "";
	}

	.calendar-day.marked[aria-pressed="true"]::after {
		border-color: currentColor;
	}
</style>
