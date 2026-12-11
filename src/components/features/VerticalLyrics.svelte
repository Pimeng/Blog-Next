<script lang="ts">
	import { onDestroy, onMount } from "svelte";
	import EqualizerBars from "./music/EqualizerBars.svelte";
	import { findLyricIndexAtTime } from "./music/lrc-parser";
	import { splitLyricAndTranslation } from "./music/lyrics-parser";
	import {
		computeContextMenuPosition,
		DEFAULT_PREFS,
		LYRICS_COLLAPSED_KEY,
		type LyricsPrefs,
		loadLyricsPrefs,
		saveLyricsPrefs,
	} from "./music/lyrics-prefs";
	import { getMusicApi, subscribeMusicEvents } from "./music/music-client";
	import type { LyricLine, Track } from "./music/music-types";
	import VerticalLyricsMenu from "./music/VerticalLyricsMenu.svelte";

	let isPlaying = false;
	let currentTrack: Track | null = null;
	let lyrics: LyricLine[] = [];
	let currentLrcIndex = -1;
	let currentTime = 0;
	let collapsed = false;
	let mounted = false;
	let isOnMusicPage = false;

	function syncRouteState() {
		if (typeof window === "undefined") return;
		isOnMusicPage =
			window.location.pathname === "/music" ||
			window.location.pathname.startsWith("/music/");
	}

	let prefs: LyricsPrefs = { ...DEFAULT_PREFS };
	let menuOpen = false;
	let menuX = 0;
	let menuY = 0;
	let menuEl: HTMLDivElement | undefined;
	let desktopPanelEl: HTMLElement | undefined;
	let mobileBarEl: HTMLElement | undefined;
	let unsubscribe: (() => void) | null = null;

	// Direct drag state (desktop free-drag + mobile vertical-drag)
	let draggingDesktop = false;
	let dragStartX = 0;
	let dragStartY = 0;
	let dragOrigLeft = 0;
	let dragOrigCenterY = 0;
	let dragPanelW = 48;
	let dragPanelH = 200;

	let draggingMobile = false;
	let mobileDragStartY = 0;
	let mobileOrigBottom = 12;

	function onDesktopPointerDown(e: PointerEvent) {
		if (e.button !== 0 || !desktopPanelEl) return;
		if ((e.target as HTMLElement | null)?.closest("button")) return;
		menuOpen = false;
		const rect = desktopPanelEl.getBoundingClientRect();
		draggingDesktop = true;
		dragStartX = e.clientX;
		dragStartY = e.clientY;
		dragOrigLeft = rect.left;
		dragOrigCenterY = rect.top + rect.height / 2;
		dragPanelW = rect.width;
		dragPanelH = rect.height;
		desktopPanelEl.setPointerCapture(e.pointerId);
	}

	function onDesktopPointerMove(e: PointerEvent) {
		if (!draggingDesktop || !desktopPanelEl) return;
		const vw = window.innerWidth || 1280;
		const vh = window.innerHeight || 720;
		const pad = 8;

		// Re-measure live in case orientation flipped between vertical & horizontal mid-drag
		const liveRect = desktopPanelEl.getBoundingClientRect();
		const curW = liveRect.width || dragPanelW;
		const curH = liveRect.height || dragPanelH;

		const rawCenterX = dragOrigLeft + dragPanelW / 2 + (e.clientX - dragStartX);
		const rawCenterY = dragOrigCenterY + (e.clientY - dragStartY);

		const minCenterX = Math.min(vw / 2, pad + curW / 2);
		const maxCenterX = Math.max(minCenterX, vw - pad - curW / 2);
		const minCenterY = Math.min(vh / 2, 68 + curH / 2);
		const maxCenterY = Math.max(minCenterY, vh - 12 - curH / 2);

		const nextCenterX = Math.max(minCenterX, Math.min(maxCenterX, rawCenterX));
		const nextCenterY = Math.max(minCenterY, Math.min(maxCenterY, rawCenterY));
		const nextLeft = nextCenterX - curW / 2;

		const side: "left" | "right" = nextCenterX < vw / 2 ? "left" : "right";
		const edgeOffset = Math.round(
			side === "left" ? nextLeft : vw - (nextLeft + curW),
		);
		const offsetY = Number((((nextCenterY / vh) - 0.5) * 100).toFixed(2));

		prefs = {
			...prefs,
			side,
			edgeOffset: Math.max(4, edgeOffset),
			offsetY: Math.max(-42, Math.min(42, offsetY)),
		};
	}

	function onDesktopPointerUp(e: PointerEvent) {
		if (!draggingDesktop) return;
		draggingDesktop = false;
		try {
			desktopPanelEl?.releasePointerCapture(e.pointerId);
		} catch {
			// ignore
		}
		saveLyricsPrefs(prefs);
	}

	function onMobilePointerDown(e: PointerEvent) {
		if (e.button !== 0 || !mobileBarEl) return;
		if ((e.target as HTMLElement | null)?.closest("button")) return;
		draggingMobile = true;
		mobileDragStartY = e.clientY;
		mobileOrigBottom = prefs.mobileBottom;
		mobileBarEl.setPointerCapture(e.pointerId);
	}

	function onMobilePointerMove(e: PointerEvent) {
		if (!draggingMobile) return;
		const vh = window.innerHeight || 800;
		const maxBottom = Math.max(120, vh - 140);
		const nextBottom = Math.round(
			Math.max(12, Math.min(maxBottom, mobileOrigBottom - (e.clientY - mobileDragStartY))),
		);
		prefs = { ...prefs, mobileBottom: nextBottom };
	}

	function onMobilePointerUp(e: PointerEvent) {
		if (!draggingMobile) return;
		draggingMobile = false;
		try {
			mobileBarEl?.releasePointerCapture(e.pointerId);
		} catch {
			// ignore
		}
		saveLyricsPrefs(prefs);
	}

	function syncFromApi() {
		const api = getMusicApi();
		if (!api) return;
		const st = api.getState();
		isPlaying = Boolean(st.isPlaying);
		currentTrack = st.track || null;
		lyrics = st.lyrics || [];
		currentLrcIndex = st.currentLrcIndex ?? -1;
		currentTime = st.currentTime || 0;
	}

	function setCollapsed(next: boolean) {
		collapsed = next;
		if (next) menuOpen = false;
		try {
			localStorage.setItem(LYRICS_COLLAPSED_KEY, next ? "1" : "0");
		} catch {
			// ignore storage errors
		}
	}

	function updatePref<K extends keyof LyricsPrefs>(key: K, value: LyricsPrefs[K]) {
		prefs = { ...prefs, [key]: value };
		saveLyricsPrefs(prefs);
	}

	function resetPrefs() {
		prefs = { ...DEFAULT_PREFS };
		saveLyricsPrefs(prefs);
	}

	function handleContextMenu(e: MouseEvent) {
		e.preventDefault();
		const pos = computeContextMenuPosition(
			e.clientX,
			e.clientY,
			window.innerWidth,
			window.innerHeight,
		);
		menuX = pos.x;
		menuY = pos.y;
		menuOpen = true;
	}

	function handleDocPointerDown(e: MouseEvent) {
		if (menuOpen && menuEl && !menuEl.contains(e.target as Node)) {
			menuOpen = false;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (menuOpen && e.key === "Escape") {
			menuOpen = false;
		}
	}

	onMount(() => {
		try {
			collapsed = localStorage.getItem(LYRICS_COLLAPSED_KEY) === "1";
		} catch {
			collapsed = false;
		}
		prefs = loadLyricsPrefs();
		syncRouteState();
		syncFromApi();
		mounted = true;

		unsubscribe = subscribeMusicEvents({
			onInit: syncFromApi,
			onTrack: syncFromApi,
			onPlayState: (playing) => {
				isPlaying = playing;
				if (!isPlaying) menuOpen = false;
			},
			onTime: (d) => {
				if (typeof d.currentTime === "number" && !Number.isNaN(d.currentTime)) {
					currentTime = d.currentTime;
				}
			},
			onLyrics: (d) => {
				lyrics = d.lyrics || [];
				currentLrcIndex = -1;
			},
			onLrcIndex: (idx) => {
				currentLrcIndex = idx;
			},
		});
		document.addEventListener("mousedown", handleDocPointerDown);
		document.addEventListener("astro:page-load", syncRouteState);
		window.addEventListener("keydown", handleKeydown);
	});

	onDestroy(() => {
		if (typeof window === "undefined") return;
		unsubscribe?.();
		document.removeEventListener("mousedown", handleDocPointerDown);
		document.removeEventListener("astro:page-load", syncRouteState);
		window.removeEventListener("keydown", handleKeydown);
	});

	$: effectiveLrcIndex =
		lyrics.length === 0
			? -1
			: Math.abs(prefs.timeOffset) < 0.01
				? currentLrcIndex
				: findLyricIndexAtTime(lyrics, currentTime + prefs.timeOffset);

	$: parsedLyric = splitLyricAndTranslation(
		lyrics,
		effectiveLrcIndex,
		currentTrack,
	);
	$: activeLyric = parsedLyric.original;
	$: translatedLyric = parsedLyric.translation;

	$: showingLyrics = Boolean(activeLyric);
	$: primaryCol = showingLyrics ? activeLyric : (currentTrack?.name?.trim() || "");
	$: secondaryCol = showingLyrics
		? translatedLyric
		: (currentTrack?.artist?.trim() || "");

	$: shouldDisplay =
		mounted && isPlaying && !isOnMusicPage && Boolean(primaryCol);

	$: isHorizontal =
		prefs.orientationMode === "horizontal" ||
		(prefs.orientationMode === "auto" && Math.abs(prefs.offsetY) > 26);

	$: panelStyle = [
		`--vl-scale: ${prefs.scale}`,
		`top: calc(50% + ${prefs.offsetY}vh)`,
		prefs.side === "left"
			? `left: min(${prefs.edgeOffset}px, calc(100vw - ${isHorizontal ? 220 : 68}px))`
			: `right: min(${prefs.edgeOffset}px, calc(100vw - ${isHorizontal ? 220 : 68}px))`,
	].join("; ");

	$: tabStyle = `top: calc(50% + ${prefs.offsetY}vh)`;
	$: mobileBarStyle = `bottom: max(${prefs.mobileBottom}px, env(safe-area-inset-bottom))`;
</script>

<!-- Expanded Floating Lyrics (vertical on sides, auto horizontal near top/bottom) -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside
	bind:this={desktopPanelEl}
	aria-label={isHorizontal ? "横排歌词" : "竖排歌词"}
	aria-hidden={!shouldDisplay || collapsed}
	data-visible={shouldDisplay && !collapsed}
	data-side={prefs.side}
	data-dragging={draggingDesktop}
	data-horizontal={isHorizontal}
	style={panelStyle}
	title="按住拖动调整位置（拖至上下边缘自动切换横排）· 右键更多设置"
	on:contextmenu={handleContextMenu}
	on:pointerdown={onDesktopPointerDown}
	on:pointermove={onDesktopPointerMove}
	on:pointerup={onDesktopPointerUp}
	on:pointercancel={onDesktopPointerUp}
	class="tea-vlyrics-panel hidden md:flex fixed -translate-y-1/2 z-30 items-center rounded-2xl border border-[var(--border)] bg-[var(--surface-glass)] backdrop-blur-md shadow-[var(--shadow-sm)] select-none touch-none cursor-grab active:cursor-grabbing {isHorizontal ? 'flex-row gap-3 py-2.5 px-3.5 max-w-[min(78vw,560px)]' : 'flex-col gap-2.5 py-3 px-2.5'}"
>
	<div class="flex items-center shrink-0 {isHorizontal ? 'flex-row gap-2.5' : 'flex-col gap-1.5'}">
		<EqualizerBars
			paused={!shouldDisplay || collapsed}
			containerClass="h-2.5 w-3 gap-[2px]"
		/>
		<span class="bg-[var(--border-strong)] rounded-full {isHorizontal ? 'w-[1px] h-4' : 'w-3 h-[1px]'}"></span>
	</div>

	<div class="tea-vlyrics-body" class:is-horizontal={isHorizontal}>
		{#if primaryCol}
			{#key `${showingLyrics ? "l" : "t"}:${primaryCol}`}
				<p class="tea-vlyrics-line tea-vlyrics-active">
					{primaryCol}
				</p>
			{/key}
		{/if}

		{#if secondaryCol}
			{#key `${showingLyrics ? "l" : "t"}:${secondaryCol}`}
				<p class="tea-vlyrics-line tea-vlyrics-trans">
					{secondaryCol}
				</p>
			{/key}
		{/if}
	</div>

	<button
		type="button"
		on:click={() => setCollapsed(true)}
		tabindex={shouldDisplay && !collapsed ? 0 : -1}
		aria-label="收起悬浮歌词"
		title="收起悬浮歌词"
		class="w-6 h-6 rounded-full flex items-center justify-center text-[var(--ink-faint)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer shrink-0 {isHorizontal ? '' : 'mt-0.5'}"
	>
		<svg
			class="w-3 h-3 transition-transform"
			class:rotate-180={prefs.side === "left"}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2.2"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<path d="M9 18l6-6-6-6"></path>
		</svg>
	</button>
</aside>

<!-- Collapsed Edge Tab (only when playing + collapsed) -->
<button
	type="button"
	on:click={() => setCollapsed(false)}
	on:contextmenu={handleContextMenu}
	aria-label="展开竖排歌词"
	title="展开竖排歌词（右键调节设置）"
	aria-hidden={!shouldDisplay || !collapsed}
	tabindex={shouldDisplay && collapsed ? 0 : -1}
	data-visible={shouldDisplay && collapsed}
	data-side={prefs.side}
	style={tabStyle}
	class="tea-vlyrics-tab hidden md:flex fixed -translate-y-1/2 z-30 flex-col items-center gap-1.5 py-2.5 px-1.5 border bg-[var(--surface-glass)] backdrop-blur-md shadow-[var(--shadow-sm)] text-[var(--ink-muted)] hover:text-[var(--accent)] hover:border-[var(--accent-border)] cursor-pointer"
	class:right-0={prefs.side === "right"}
	class:rounded-l-xl={prefs.side === "right"}
	class:border-r-0={prefs.side === "right"}
	class:left-0={prefs.side === "left"}
	class:rounded-r-xl={prefs.side === "left"}
	class:border-l-0={prefs.side === "left"}
	class:border-[var(--border)]={true}
>
	<span class="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse"></span>
	<span class="tea-vlyrics-tab-label text-[0.7rem] font-medium tracking-widest">词</span>
</button>

<!-- Mobile Bottom Lyrics Bar (vertically draggable) -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside
	bind:this={mobileBarEl}
	aria-label="底部歌词"
	aria-hidden={!shouldDisplay || collapsed}
	data-visible={shouldDisplay && !collapsed}
	data-dragging={draggingMobile}
	style={mobileBarStyle}
	on:pointerdown={onMobilePointerDown}
	on:pointermove={onMobilePointerMove}
	on:pointerup={onMobilePointerUp}
	on:pointercancel={onMobilePointerUp}
	class="tea-mlyrics-bar md:hidden fixed left-3 right-3 z-30 max-w-lg mx-auto px-3.5 py-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-glass)] backdrop-blur-md shadow-[var(--shadow-sm)] flex items-center gap-2.5 select-none touch-none cursor-grab active:cursor-grabbing"
>
	<EqualizerBars
		paused={!shouldDisplay || collapsed}
		containerClass="h-3 w-3.5 gap-[2px] shrink-0"
	/>

	<div class="flex-1 min-w-0">
		{#if primaryCol}
			{#key `m:${showingLyrics ? "l" : "t"}:${primaryCol}`}
				<p class="tea-mlyrics-line tea-mlyrics-active truncate">
					{primaryCol}
				</p>
			{/key}
		{/if}

		{#if secondaryCol}
			{#key `m:${showingLyrics ? "l" : "t"}:${secondaryCol}`}
				<p class="tea-mlyrics-line tea-mlyrics-trans truncate">
					{secondaryCol}
				</p>
			{/key}
		{/if}
	</div>

	<button
		type="button"
		on:click={() => setCollapsed(true)}
		tabindex={shouldDisplay && !collapsed ? 0 : -1}
		aria-label="收起底部歌词"
		title="收起歌词"
		class="w-7 h-7 rounded-full flex items-center justify-center text-[var(--ink-faint)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer shrink-0"
	>
		<svg
			class="w-3.5 h-3.5"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2.2"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<path d="M6 9l6 6 6-6"></path>
		</svg>
	</button>
</aside>

<!-- Mobile Bottom Collapsed Pill -->
<button
	type="button"
	on:click={() => setCollapsed(false)}
	aria-label="展开底部歌词"
	title="展开歌词"
	aria-hidden={!shouldDisplay || !collapsed}
	tabindex={shouldDisplay && collapsed ? 0 : -1}
	data-visible={shouldDisplay && collapsed}
	class="tea-mlyrics-pill md:hidden fixed left-3 bottom-[max(0.85rem,env(safe-area-inset-bottom))] z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-glass)] backdrop-blur-md shadow-[var(--shadow-sm)] text-[var(--ink-muted)] hover:text-[var(--accent)] hover:border-[var(--accent-border)] cursor-pointer"
>
	<span class="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse"></span>
	<span class="text-xs font-medium">词</span>
</button>

<VerticalLyricsMenu
	bind:menuEl
	{menuOpen}
	{menuX}
	{menuY}
	{prefs}
	{collapsed}
	onUpdatePref={updatePref}
	onResetPrefs={resetPrefs}
	onToggleCollapsed={() => setCollapsed(!collapsed)}
	onClose={() => (menuOpen = false)}
/>

<style>
	.tea-vlyrics-panel {
		opacity: 0;
		transform: translate3d(18px, 0, 0) scale(0.97);
		visibility: hidden;
		pointer-events: none;
		transition:
			opacity 0.28s ease,
			transform 0.36s cubic-bezier(0.22, 1, 0.36, 1),
			visibility 0.28s ease,
			border-color 0.2s ease,
			top 0.16s ease,
			left 0.16s ease,
			right 0.16s ease;
	}

	.tea-vlyrics-panel[data-side="left"] {
		transform: translate3d(-18px, 0, 0) scale(0.97);
	}

	.tea-vlyrics-panel[data-visible="true"] {
		opacity: 1;
		transform: translate3d(0, 0, 0) scale(1);
		visibility: visible;
		pointer-events: auto;
	}

	.tea-vlyrics-panel[data-dragging="true"],
	.tea-mlyrics-bar[data-dragging="true"] {
		transition: none !important;
		border-color: var(--accent-border);
	}

	.tea-vlyrics-panel:hover {
		border-color: var(--accent-border);
	}

	.tea-vlyrics-body {
		writing-mode: vertical-rl;
		text-orientation: mixed;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: calc(0.45rem * var(--vl-scale, 1));
		max-height: 62vh;
		padding: 0.15rem 0;
	}

	.tea-vlyrics-body.is-horizontal {
		writing-mode: horizontal-tb;
		text-orientation: initial;
		max-height: none;
		max-width: min(64vw, 460px);
		min-width: 0;
		gap: calc(0.15rem * var(--vl-scale, 1));
		padding: 0;
	}

	.tea-vlyrics-line {
		margin: 0;
		max-height: 58vh;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.tea-vlyrics-body.is-horizontal .tea-vlyrics-line {
		max-height: none;
		max-width: 100%;
		letter-spacing: 0.02em;
	}

	.tea-vlyrics-active {
		font-size: calc(0.84rem * var(--vl-scale, 1));
		line-height: 1.5;
		letter-spacing: 0.12em;
		font-weight: 500;
		color: var(--ink);
		animation: teaVertLyricIn 0.38s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.tea-vlyrics-trans {
		font-size: calc(0.74rem * var(--vl-scale, 1));
		line-height: 1.45;
		letter-spacing: 0.1em;
		color: var(--ink-muted);
		animation: teaVertTransIn 0.42s 0.04s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.tea-vlyrics-tab {
		opacity: 0;
		transform: translate3d(100%, 0, 0);
		visibility: hidden;
		pointer-events: none;
		transition:
			opacity 0.22s ease,
			transform 0.3s cubic-bezier(0.22, 1, 0.36, 1),
			visibility 0.22s ease,
			color 0.18s ease,
			border-color 0.18s ease;
	}

	.tea-vlyrics-tab[data-side="left"] {
		transform: translate3d(-100%, 0, 0);
	}

	.tea-vlyrics-tab[data-visible="true"] {
		opacity: 1;
		transform: translate3d(0, 0, 0);
		visibility: visible;
		pointer-events: auto;
	}

	.tea-vlyrics-tab-label {
		writing-mode: vertical-rl;
		text-orientation: upright;
	}

	.tea-mlyrics-bar,
	.tea-mlyrics-pill {
		opacity: 0;
		transform: translate3d(0, 16px, 0) scale(0.98);
		visibility: hidden;
		pointer-events: none;
		transition:
			opacity 0.24s ease,
			transform 0.32s cubic-bezier(0.22, 1, 0.36, 1),
			visibility 0.24s ease;
	}

	.tea-mlyrics-bar[data-visible="true"],
	.tea-mlyrics-pill[data-visible="true"] {
		opacity: 1;
		transform: translate3d(0, 0, 0) scale(1);
		visibility: visible;
		pointer-events: auto;
	}

	.tea-mlyrics-line {
		margin: 0;
	}

	.tea-mlyrics-active {
		font-size: 0.84rem;
		line-height: 1.4;
		font-weight: 500;
		color: var(--ink);
		animation: teaVertLyricIn 0.34s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.tea-mlyrics-trans {
		font-size: 0.72rem;
		line-height: 1.35;
		color: var(--ink-muted);
		margin-top: 0.1rem;
		animation: teaVertTransIn 0.38s 0.04s cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	@keyframes teaVertLyricIn {
		from {
			opacity: 0;
			transform: translateY(10px);
			filter: blur(2px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
			filter: blur(0);
		}
	}

	@keyframes teaVertTransIn {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.tea-vlyrics-active,
		.tea-vlyrics-trans,
		.tea-mlyrics-active,
		.tea-mlyrics-trans {
			animation: none !important;
		}

		.tea-vlyrics-panel,
		.tea-vlyrics-tab,
		.tea-mlyrics-bar,
		.tea-mlyrics-pill {
			transition: none !important;
		}
	}
</style>
