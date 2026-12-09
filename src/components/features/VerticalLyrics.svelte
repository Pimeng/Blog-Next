<script lang="ts">
	import { onDestroy, onMount } from "svelte";

	interface Track {
		name: string;
		artist: string;
		url: string;
		pic?: string;
		lrc?: string;
	}

	interface LyricLine {
		time: number;
		text: string;
	}

	interface LyricsPrefs {
		side: "right" | "left";
		scale: number; // 0.8 ~ 1.35
		offsetY: number; // -30 ~ 30 (vh)
		edgeOffset: number; // 4 ~ 64 (px)
		timeOffset: number; // -3.0 ~ 3.0 (seconds, positive = earlier)
	}

	const STORAGE_KEY = "tea-vertical-lyrics-collapsed";
	const PREFS_KEY = "tea-vertical-lyrics-prefs";

	const DEFAULT_PREFS: LyricsPrefs = {
		side: "right",
		scale: 1,
		offsetY: 0,
		edgeOffset: 14,
		timeOffset: 0,
	};

	const META_LINE_RE =
		/^(?:作词|作曲|编曲|词曲|填词|谱曲|原唱|翻唱|演唱|歌手|制作人?|监制|混音|母带|录音|和声|吉他|贝斯|鼓|键盘|弦乐|策划|统筹|出品|发行|词|曲|唱|编|混|OP|SP|Lyrics?\s*by|Composed\s*by|Arranged\s*by|Produced\s*by|Lyricist|Composer|Arranger|Producer|Vocal|Mixing|Mastering)\s*[:：]/i;

	function clamp(val: number, min: number, max: number) {
		return Math.max(min, Math.min(max, val));
	}

	function loadPrefs(): LyricsPrefs {
		try {
			const raw = localStorage.getItem(PREFS_KEY);
			if (!raw) return { ...DEFAULT_PREFS };
			const parsed = JSON.parse(raw);
			return {
				side: parsed.side === "left" ? "left" : "right",
				scale: clamp(Number(parsed.scale) || 1, 0.8, 1.35),
				offsetY: clamp(Number(parsed.offsetY) || 0, -30, 30),
				edgeOffset: clamp(
					Number.isFinite(Number(parsed.edgeOffset))
						? Number(parsed.edgeOffset)
						: DEFAULT_PREFS.edgeOffset,
					4,
					64,
				),
				timeOffset: clamp(Number(parsed.timeOffset) || 0, -3, 3),
			};
		} catch {
			return { ...DEFAULT_PREFS };
		}
	}

	function savePrefs(next: LyricsPrefs) {
		try {
			localStorage.setItem(PREFS_KEY, JSON.stringify(next));
		} catch {
			// ignore storage errors
		}
	}

	function isMetaLine(text: string, track: Track | null): boolean {
		const trimmed = text.trim();
		if (!trimmed) return true;
		if (META_LINE_RE.test(trimmed)) return true;
		if (track?.name) {
			const lower = trimmed.toLowerCase();
			const nameLower = track.name.trim().toLowerCase();
			if (
				lower === nameLower ||
				(track.artist &&
					(lower === `${nameLower} - ${track.artist.trim().toLowerCase()}` ||
						lower === `${nameLower}-${track.artist.trim().toLowerCase()}`))
			) {
				return true;
			}
		}
		return false;
	}

	function splitLyricAndTranslation(
		lines: LyricLine[],
		index: number,
		track: Track | null,
	): { original: string; translation: string } {
		if (index < 0 || !lines[index]) {
			return { original: "", translation: "" };
		}

		// Case 1: Same-timestamp pair in LRC (original line followed by translated line)
		const curr = lines[index];
		const prev = index > 0 ? lines[index - 1] : null;
		if (prev && Math.abs(curr.time - prev.time) < 0.05) {
			const prevText = prev.text.trim();
			const currText = curr.text.trim();
			const prevValid = prevText && !isMetaLine(prevText, track);
			const currValid = currText && !isMetaLine(currText, track);
			if (prevValid && currValid && prevText !== currText) {
				return { original: prevText, translation: currText };
			}
		}

		const raw = curr.text.trim();
		if (!raw || isMetaLine(raw, track)) {
			return { original: "", translation: "" };
		}

		// Case 2: Meting inline translation format: "原歌词 (翻译)" or "原歌词（翻译）"
		const parenMatch = raw.match(/^(.+?)\s*[（(]([^()（）]{2,})[）)]$/);
		if (parenMatch) {
			const left = parenMatch[1].trim();
			const right = parenMatch[2].trim();
			const hasCjk = /[\u4e00-\u9fff]/.test(right);
			if (left && (hasCjk || right.length >= 6)) {
				return { original: left, translation: right };
			}
		}

		// Case 3: Slash-separated bilingual line: "Original / 中文翻译"
		const slashMatch = raw.match(/^(.+?)\s+\/\s+(.+)$/);
		if (slashMatch) {
			const left = slashMatch[1].trim();
			const right = slashMatch[2].trim();
			if (left.length >= 2 && right.length >= 2) {
				return { original: left, translation: right };
			}
		}

		return { original: raw, translation: "" };
	}

	let isPlaying = false;
	let currentTrack: Track | null = null;
	let lyrics: LyricLine[] = [];
	let currentLrcIndex = -1;
	let currentTime = 0;
	let collapsed = false;
	let mounted = false;

	let prefs: LyricsPrefs = { ...DEFAULT_PREFS };
	let menuOpen = false;
	let menuX = 0;
	let menuY = 0;
	let menuEl: HTMLDivElement;

	function getApi() {
		return (window as any).__fireflyMusic;
	}

	function syncFromApi() {
		const api = getApi();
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
			localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
		} catch {
			// ignore storage errors
		}
	}

	function updatePref<K extends keyof LyricsPrefs>(key: K, value: LyricsPrefs[K]) {
		prefs = { ...prefs, [key]: value };
		savePrefs(prefs);
	}

	function resetPrefs() {
		prefs = { ...DEFAULT_PREFS };
		savePrefs(prefs);
	}

	function handleContextMenu(e: MouseEvent) {
		e.preventDefault();
		const menuW = 248;
		const menuH = 310;
		const pad = 12;
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		menuX = clamp(
			e.clientX + menuW + pad > vw ? e.clientX - menuW : e.clientX,
			pad,
			Math.max(pad, vw - menuW - pad),
		);
		menuY = clamp(
			e.clientY + menuH + pad > vh ? vh - menuH - pad : e.clientY,
			pad,
			Math.max(pad, vh - menuH - pad),
		);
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

	const onInit = () => syncFromApi();
	const onTrack = () => syncFromApi();
	const onPlayState = (e: Event) => {
		isPlaying = Boolean((e as CustomEvent).detail?.isPlaying);
		if (!isPlaying) menuOpen = false;
	};
	const onTime = (e: Event) => {
		const ct = (e as CustomEvent).detail?.currentTime;
		if (typeof ct === "number" && !Number.isNaN(ct)) {
			currentTime = ct;
		}
	};
	const onLyrics = (e: Event) => {
		lyrics = (e as CustomEvent).detail?.lyrics || [];
		currentLrcIndex = -1;
	};
	const onLrcIndex = (e: Event) => {
		currentLrcIndex = (e as CustomEvent).detail?.index ?? -1;
	};

	onMount(() => {
		try {
			collapsed = localStorage.getItem(STORAGE_KEY) === "1";
		} catch {
			collapsed = false;
		}
		prefs = loadPrefs();
		syncFromApi();
		mounted = true;

		window.addEventListener("fm:init", onInit);
		window.addEventListener("fm:track", onTrack);
		window.addEventListener("fm:play-state", onPlayState);
		window.addEventListener("fm:time", onTime);
		window.addEventListener("fm:lyrics", onLyrics);
		window.addEventListener("fm:lrc-index", onLrcIndex);
		document.addEventListener("mousedown", handleDocPointerDown);
		window.addEventListener("keydown", handleKeydown);
	});

	onDestroy(() => {
		if (typeof window === "undefined") return;
		window.removeEventListener("fm:init", onInit);
		window.removeEventListener("fm:track", onTrack);
		window.removeEventListener("fm:play-state", onPlayState);
		window.removeEventListener("fm:time", onTime);
		window.removeEventListener("fm:lyrics", onLyrics);
		window.removeEventListener("fm:lrc-index", onLrcIndex);
		document.removeEventListener("mousedown", handleDocPointerDown);
		window.removeEventListener("keydown", handleKeydown);
	});

	$: effectiveLrcIndex = (() => {
		if (lyrics.length === 0) return -1;
		if (Math.abs(prefs.timeOffset) < 0.01) return currentLrcIndex;
		const target = currentTime + prefs.timeOffset;
		let idx = -1;
		for (let i = 0; i < lyrics.length; i++) {
			if (target >= lyrics[i].time) idx = i;
			else break;
		}
		return idx;
	})();

	$: parsedLyric = splitLyricAndTranslation(lyrics, effectiveLrcIndex, currentTrack);
	$: activeLyric = parsedLyric.original;
	$: translatedLyric = parsedLyric.translation;

	$: showingLyrics = Boolean(activeLyric);
	$: primaryCol = showingLyrics ? activeLyric : (currentTrack?.name?.trim() || "");
	$: secondaryCol = showingLyrics
		? translatedLyric
		: (currentTrack?.artist?.trim() || "");

	// Show while playing: song title + artist before lyrics start, then lyrics (+ translation)
	$: shouldDisplay = mounted && isPlaying && Boolean(primaryCol);

	$: panelStyle = [
		`--vl-scale: ${prefs.scale}`,
		`top: calc(50% + ${prefs.offsetY}vh)`,
		prefs.side === "left"
			? `left: ${prefs.edgeOffset}px`
			: `right: ${prefs.edgeOffset}px`,
	].join("; ");

	$: tabStyle = `top: calc(50% + ${prefs.offsetY}vh)`;
</script>

<!-- Expanded Vertical Lyrics Scroll -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside
	aria-label="竖排歌词"
	aria-hidden={!shouldDisplay || collapsed}
	data-visible={shouldDisplay && !collapsed}
	data-side={prefs.side}
	style={panelStyle}
	title="右键可调节歌词大小、位置与偏移"
	on:contextmenu={handleContextMenu}
	class="tea-vlyrics-panel hidden md:flex fixed -translate-y-1/2 z-30 flex-col items-center gap-2.5 py-3 px-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-glass)] backdrop-blur-md shadow-[var(--shadow-sm)] select-none"
>
	<!-- Top mini bar: accent pulse + divider -->
	<div class="flex flex-col items-center gap-1.5">
		<span class="flex items-end justify-center gap-[2px] h-2.5 w-3" aria-hidden="true">
			<span class="tea-v-eq tea-v-eq-1" class:is-paused={!shouldDisplay || collapsed}></span>
			<span class="tea-v-eq tea-v-eq-2" class:is-paused={!shouldDisplay || collapsed}></span>
			<span class="tea-v-eq tea-v-eq-3" class:is-paused={!shouldDisplay || collapsed}></span>
		</span>
		<span class="w-3 h-[1px] bg-[var(--border-strong)] rounded-full"></span>
	</div>

	<!-- Vertical-RL Display: Song title & artist during intro, then active lyric & translation -->
	<div class="tea-vlyrics-body">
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

	<!-- Subtle collapse button -->
	<button
		type="button"
		on:click={() => setCollapsed(true)}
		tabindex={shouldDisplay && !collapsed ? 0 : -1}
		aria-label="收起竖排歌词"
		title="收起竖排歌词"
		class="mt-0.5 w-6 h-6 rounded-full flex items-center justify-center text-[var(--ink-faint)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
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

<!-- Right-click Settings Menu -->
<div
	bind:this={menuEl}
	role="dialog"
	aria-label="竖排歌词设置"
	aria-hidden={!menuOpen}
	data-open={menuOpen}
	style="left: {menuX}px; top: {menuY}px;"
	class="tea-vlyrics-menu fixed z-[60] w-[248px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-md)] p-3.5 text-xs select-none"
>
	<div class="flex items-center justify-between pb-2 mb-2.5 border-b border-[var(--border)]">
		<span class="font-bold text-[var(--ink)] flex items-center gap-1.5">
			<span class="w-1.5 h-1.5 rounded-full bg-[var(--accent)]"></span>
			<span>歌词调节</span>
		</span>
		<button
			type="button"
			on:click={resetPrefs}
			tabindex={menuOpen ? 0 : -1}
			class="text-[0.7rem] text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
		>
			重置默认
		</button>
	</div>

	<div class="space-y-3">
		<!-- Side selector -->
		<div class="flex items-center justify-between gap-2">
			<span class="text-[var(--ink-secondary)]">停靠位置</span>
			<div class="inline-flex rounded-lg bg-[var(--bg-subtle)] p-0.5 border border-[var(--border)]">
				<button
					type="button"
					on:click={() => updatePref("side", "left")}
					tabindex={menuOpen ? 0 : -1}
					class="px-2.5 py-0.5 rounded-md text-[0.7rem] font-medium transition-colors cursor-pointer"
					class:bg-[var(--surface)]={prefs.side === "left"}
					class:text-[var(--accent)]={prefs.side === "left"}
					class:shadow-xs={prefs.side === "left"}
					class:text-[var(--ink-muted)]={prefs.side !== "left"}
				>
					左侧
				</button>
				<button
					type="button"
					on:click={() => updatePref("side", "right")}
					tabindex={menuOpen ? 0 : -1}
					class="px-2.5 py-0.5 rounded-md text-[0.7rem] font-medium transition-colors cursor-pointer"
					class:bg-[var(--surface)]={prefs.side === "right"}
					class:text-[var(--accent)]={prefs.side === "right"}
					class:shadow-xs={prefs.side === "right"}
					class:text-[var(--ink-muted)]={prefs.side !== "right"}
				>
					右侧
				</button>
			</div>
		</div>

		<!-- Font scale -->
		<label class="block space-y-1">
			<div class="flex items-center justify-between text-[var(--ink-secondary)]">
				<span>整体大小</span>
				<span class="font-mono text-[0.7rem] text-[var(--ink-muted)]">
					{Math.round(prefs.scale * 100)}%
				</span>
			</div>
			<input
				type="range"
				min="0.8"
				max="1.35"
				step="0.05"
				value={prefs.scale}
				on:input={(e) =>
					updatePref("scale", Number.parseFloat((e.target as HTMLInputElement).value))}
				tabindex={menuOpen ? 0 : -1}
				class="w-full accent-[var(--accent)] cursor-pointer"
			/>
		</label>

		<!-- Vertical offset -->
		<label class="block space-y-1">
			<div class="flex items-center justify-between text-[var(--ink-secondary)]">
				<span>上下位置</span>
				<span class="font-mono text-[0.7rem] text-[var(--ink-muted)]">
					{prefs.offsetY > 0 ? `+${prefs.offsetY}` : prefs.offsetY}vh
				</span>
			</div>
			<input
				type="range"
				min="-30"
				max="30"
				step="1"
				value={prefs.offsetY}
				on:input={(e) =>
					updatePref("offsetY", Number.parseInt((e.target as HTMLInputElement).value, 10))}
				tabindex={menuOpen ? 0 : -1}
				class="w-full accent-[var(--accent)] cursor-pointer"
			/>
		</label>

		<!-- Edge distance -->
		<label class="block space-y-1">
			<div class="flex items-center justify-between text-[var(--ink-secondary)]">
				<span>边缘距离</span>
				<span class="font-mono text-[0.7rem] text-[var(--ink-muted)]">
					{prefs.edgeOffset}px
				</span>
			</div>
			<input
				type="range"
				min="4"
				max="64"
				step="2"
				value={prefs.edgeOffset}
				on:input={(e) =>
					updatePref("edgeOffset", Number.parseInt((e.target as HTMLInputElement).value, 10))}
				tabindex={menuOpen ? 0 : -1}
				class="w-full accent-[var(--accent)] cursor-pointer"
			/>
		</label>

		<!-- Time sync offset -->
		<label class="block space-y-1">
			<div class="flex items-center justify-between text-[var(--ink-secondary)]">
				<span>时间偏移</span>
				<span class="font-mono text-[0.7rem] text-[var(--ink-muted)]">
					{prefs.timeOffset > 0 ? `+${prefs.timeOffset.toFixed(1)}` : prefs.timeOffset.toFixed(1)}s
				</span>
			</div>
			<input
				type="range"
				min="-3"
				max="3"
				step="0.1"
				value={prefs.timeOffset}
				on:input={(e) =>
					updatePref("timeOffset", Number.parseFloat((e.target as HTMLInputElement).value))}
				tabindex={menuOpen ? 0 : -1}
				class="w-full accent-[var(--accent)] cursor-pointer"
			/>
		</label>
	</div>

	<div class="mt-3 pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2">
		<button
			type="button"
			on:click={() => setCollapsed(!collapsed)}
			tabindex={menuOpen ? 0 : -1}
			class="text-[0.72rem] text-[var(--ink-secondary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
		>
			{collapsed ? "展开歌词" : "收起歌词"}
		</button>
		<button
			type="button"
			on:click={() => (menuOpen = false)}
			tabindex={menuOpen ? 0 : -1}
			class="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-secondary)] hover:text-[var(--accent)] text-[0.72rem] font-medium transition-colors cursor-pointer"
		>
			完成
		</button>
	</div>
</div>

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

	.tea-vlyrics-line {
		margin: 0;
		max-height: 58vh;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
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

	/* Right-click context settings menu */
	.tea-vlyrics-menu {
		opacity: 0;
		transform: translateY(-6px) scale(0.95);
		visibility: hidden;
		pointer-events: none;
		transition:
			opacity 0.16s ease,
			transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
			visibility 0.16s ease;
	}

	.tea-vlyrics-menu[data-open="true"] {
		opacity: 1;
		transform: translateY(0) scale(1);
		visibility: visible;
		pointer-events: auto;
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

	@keyframes teaVertEq {
		0%,
		100% {
			transform: scaleY(0.3);
		}
		50% {
			transform: scaleY(1);
		}
	}

	.tea-v-eq {
		width: 2px;
		height: 100%;
		border-radius: 9999px;
		background-color: var(--accent);
		transform-origin: bottom;
		will-change: transform;
	}

	.tea-v-eq-1 {
		animation: teaVertEq 0.72s ease-in-out -0.1s infinite;
	}

	.tea-v-eq-2 {
		animation: teaVertEq 0.58s ease-in-out -0.35s infinite;
	}

	.tea-v-eq-3 {
		animation: teaVertEq 0.84s ease-in-out -0.6s infinite;
	}

	.tea-v-eq.is-paused {
		animation-play-state: paused;
	}

	@media (prefers-reduced-motion: reduce) {
		.tea-vlyrics-active,
		.tea-vlyrics-trans,
		.tea-v-eq {
			animation: none !important;
		}

		.tea-vlyrics-panel,
		.tea-vlyrics-tab,
		.tea-vlyrics-menu {
			transition: none !important;
		}
	}
</style>
