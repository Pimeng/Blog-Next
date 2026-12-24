<script lang="ts">
import { onDestroy, onMount, tick } from "svelte";
import { getMusicApi } from "@/components/features/music/music-client";
import {
	DEFAULT_SITE_PREFERENCES,
	type FeedColumns,
	getHardwareProfile,
	type HardwareProfile,
	initSitePreferences,
	type PerformanceMode,
	type PerformanceTier,
	type PreloadMode,
	type ReadingFontSize,
	type ReadingLineHeight,
	readSitePreferences,
	resolveEffectiveTier,
	SITE_PREFERENCES_EVENT,
	type SitePreferences,
	saveSitePreferences,
} from "@/utils/site-preferences";
import { portal } from "@/utils/svelte-portal";

type SettingsTab = "performance" | "reading" | "music";

let activeTab: SettingsTab = "performance";
let open = false;
let visible = false;
let prefs: SitePreferences = { ...DEFAULT_SITE_PREFERENCES };
let hardware: HardwareProfile | null = null;
let triggerEl: HTMLButtonElement;
let popoverEl: HTMLElement;
let tabBodyEl: HTMLElement;
let tabHeightAnimation: Animation | undefined;
let popoverStyle = "";
let closeTimer: ReturnType<typeof setTimeout> | undefined;
let resetNotice = false;
let resetNoticeTimer: ReturnType<typeof setTimeout> | undefined;

const tierLabels: Record<PerformanceTier, string> = {
	smooth: "流畅优先",
	balanced: "均衡模式",
	full: "完整效果",
};

const selectClass =
	"shrink-0 max-w-[58%] text-xs rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] px-2 py-1.5 focus:outline-none focus:border-[var(--accent)] cursor-pointer";

$: tabIndex = activeTab === "performance" ? 0 : activeTab === "reading" ? 1 : 2;
$: effectiveTier = hardware
	? resolveEffectiveTier(prefs, hardware)
	: prefs.performanceMode === "auto"
		? "balanced"
		: prefs.performanceMode;

function updatePopoverPosition() {
	if (!open || !triggerEl) return;
	const rect = triggerEl.getBoundingClientRect();
	const top = Math.round(rect.bottom + 8);
	const panelWidth = Math.min(368, window.innerWidth - 16);
	const left = Math.min(
		Math.max(8, Math.round(rect.right - panelWidth)),
		window.innerWidth - panelWidth - 8,
	);
	const maxHeight = Math.max(220, window.innerHeight - top - 12);
	popoverStyle = `top:${top}px;left:${Math.round(left)}px;max-height:${maxHeight}px;`;
}

async function openPopover() {
	if (open) return;
	clearTimeout(closeTimer);
	prefs = readSitePreferences();
	hardware = getHardwareProfile();
	open = true;
	await tick();
	updatePopoverPosition();
	requestAnimationFrame(() => {
		if (!open) return;
		visible = true;
		popoverEl?.focus({ preventScroll: true });
	});
}

function closePopover(restoreFocus = false) {
	if (!open) return;
	visible = false;
	if (restoreFocus) triggerEl?.focus({ preventScroll: true });
	clearTimeout(closeTimer);
	const delay =
		document.documentElement.dataset.teaMotion === "reduced" ? 0 : 160;
	closeTimer = setTimeout(() => {
		open = false;
	}, delay);
}

async function switchTab(tab: SettingsTab) {
	if (tab === activeTab) return;
	const oldHeight = tabBodyEl?.getBoundingClientRect().height ?? 0;
	tabHeightAnimation?.cancel();
	activeTab = tab;
	await tick();
	if (
		!tabBodyEl ||
		oldHeight <= 0 ||
		document.documentElement.dataset.teaMotion === "reduced" ||
		document.documentElement.dataset.teaPerf === "smooth"
	) {
		return;
	}
	const newHeight = tabBodyEl.getBoundingClientRect().height;
	if (Math.abs(oldHeight - newHeight) < 1) return;
	const anim = tabBodyEl.animate(
		[
			{ height: `${oldHeight}px`, overflow: "hidden" },
			{ height: `${newHeight}px`, overflow: "hidden" },
		],
		{ duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
	);
	tabHeightAnimation = anim;
	anim.onfinish = () => {
		if (tabHeightAnimation === anim) tabHeightAnimation = undefined;
	};
}

function updatePref<K extends keyof SitePreferences>(
	key: K,
	value: SitePreferences[K],
) {
	prefs = { ...prefs, [key]: value };
	saveSitePreferences(prefs);
	hardware = getHardwareProfile();
	resetNotice = false;
}

function handleAutoPlayChange(checked: boolean) {
	updatePref("autoPlayMusic", checked);
	if (!checked) return;
	const path = window.location.pathname;
	if (path !== "/music" && !path.startsWith("/music/")) return;
	const api = getMusicApi();
	if (!api) return;
	void api.init().then(() => {
		const state = api.getState();
		if (!state.isPlaying) api.loadTrack(state.currentIndex, true);
	});
}

function resetDefaults() {
	prefs = { ...DEFAULT_SITE_PREFERENCES };
	saveSitePreferences(prefs);
	hardware = getHardwareProfile();
	resetNotice = true;
	clearTimeout(resetNoticeTimer);
	resetNoticeTimer = setTimeout(() => {
		resetNotice = false;
	}, 2000);
}

function handleOutsidePointerDown(e: PointerEvent) {
	if (!open || !visible) return;
	const target = e.target;
	if (!(target instanceof Node)) return;
	if (popoverEl?.contains(target) || triggerEl?.contains(target)) return;
	closePopover(false);
}

function handleKeydown(e: KeyboardEvent) {
	if (!open || e.key !== "Escape") return;
	e.preventDefault();
	closePopover(true);
}

function handleBeforeSwap() {
	if (!open) return;
	clearTimeout(closeTimer);
	visible = false;
	open = false;
}

function handleExternalPrefsChange() {
	if (!open) return;
	prefs = readSitePreferences();
	hardware = getHardwareProfile();
}

onMount(() => {
	initSitePreferences();
	prefs = readSitePreferences();
	hardware = getHardwareProfile();
	window.addEventListener("keydown", handleKeydown);
	window.addEventListener("resize", updatePopoverPosition);
	window.addEventListener("pointerdown", handleOutsidePointerDown, true);
	window.addEventListener(SITE_PREFERENCES_EVENT, handleExternalPrefsChange);
	document.addEventListener("astro:before-swap", handleBeforeSwap);
});

onDestroy(() => {
	if (typeof window === "undefined") return;
	clearTimeout(closeTimer);
	clearTimeout(resetNoticeTimer);
	tabHeightAnimation?.cancel();
	window.removeEventListener("keydown", handleKeydown);
	window.removeEventListener("resize", updatePopoverPosition);
	window.removeEventListener("pointerdown", handleOutsidePointerDown, true);
	window.removeEventListener(SITE_PREFERENCES_EVENT, handleExternalPrefsChange);
	document.removeEventListener("astro:before-swap", handleBeforeSwap);
});
</script>

<button
	bind:this={triggerEl}
	type="button"
	on:click={() => (open ? closePopover(false) : openPopover())}
	aria-label="网站偏好设置"
	title="偏好与流畅度设置"
	aria-haspopup="dialog"
	aria-controls="tea-settings-popover"
	aria-expanded={open}
	class="tea-settings-trigger w-9 h-10 sm:w-10 md:w-9 rounded-lg border transition-[transform,background-color,border-color,color] duration-150 active:scale-92 flex items-center justify-center cursor-pointer shrink-0 {open
		? 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--accent)]'
		: 'border-transparent text-[var(--ink-secondary)] hover:border-[var(--border)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]'}"
>
	<svg
		class="w-[18px] h-[18px]"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.8"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<circle cx="12" cy="12" r="3"></circle>
		<path
			d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
		></path>
	</svg>
</button>

{#if open}
	<div
		id="tea-settings-popover"
		use:portal
		bind:this={popoverEl}
		role="dialog"
		tabindex="-1"
		aria-labelledby="tea-settings-title"
		style={popoverStyle}
		class="tea-settings-popover fixed z-[70] w-[min(23rem,calc(100vw-1rem))] rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-md)] overflow-hidden flex flex-col"
		class:is-visible={visible}
	>
		<div class="flex items-center justify-between gap-3 px-4 pt-3 pb-2.5 shrink-0">
			<div>
				<h2 id="tea-settings-title" class="text-sm font-semibold text-[var(--ink)]">偏好与阅读设置</h2>
				<p class="text-[0.7rem] text-[var(--ink-muted)] mt-0.5">仅保存在当前浏览器，更改实时生效</p>
			</div>
			<button
				type="button"
				on:click={() => closePopover(true)}
				aria-label="关闭设置"
				class="w-7 h-7 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-subtle)] flex items-center justify-center cursor-pointer"
			>
				<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
					<path d="M18 6 6 18M6 6l12 12"></path>
				</svg>
			</button>
		</div>

		<div class="px-3 pb-2.5 shrink-0">
			<div
				class="relative grid grid-cols-3 p-1 rounded-lg bg-[var(--bg-subtle)]"
				role="group"
				aria-label="设置分类"
			>
				<span aria-hidden="true" class="tea-tab-indicator" style={`transform: translateX(${tabIndex * 100}%)`}></span>
				<button
					type="button"
					aria-pressed={activeTab === "performance"}
					on:click={() => switchTab("performance")}
					class="relative z-10 rounded-md py-1.5 text-xs font-medium cursor-pointer transition-colors duration-200 {activeTab === 'performance'
						? 'text-[var(--accent)]'
						: 'text-[var(--ink-muted)] hover:text-[var(--ink)]'}"
				>
					流畅度
				</button>
				<button
					type="button"
					aria-pressed={activeTab === "reading"}
					on:click={() => switchTab("reading")}
					class="relative z-10 rounded-md py-1.5 text-xs font-medium cursor-pointer transition-colors duration-200 {activeTab === 'reading'
						? 'text-[var(--accent)]'
						: 'text-[var(--ink-muted)] hover:text-[var(--ink)]'}"
				>
					阅读
				</button>
				<button
					type="button"
					aria-pressed={activeTab === "music"}
					on:click={() => switchTab("music")}
					class="relative z-10 rounded-md py-1.5 text-xs font-medium cursor-pointer transition-colors duration-200 {activeTab === 'music'
						? 'text-[var(--accent)]'
						: 'text-[var(--ink-muted)] hover:text-[var(--ink)]'}"
				>
					音乐
				</button>
			</div>
		</div>

		<div bind:this={tabBodyEl} class="overflow-y-auto px-4 py-3 border-t border-[var(--border)]">
			{#key activeTab}
				<div class="tea-settings-tab-panel">
					{#if activeTab === "performance"}
						<div class="space-y-3">
							<div class="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)]/45 p-3 space-y-2">
								<div class="flex items-center justify-between gap-3">
									<label for="tea-perf-mode" class="text-sm font-medium text-[var(--ink)]">性能模式</label>
									<select
										id="tea-perf-mode"
										value={prefs.performanceMode}
										on:change={(e) => updatePref("performanceMode", (e.currentTarget as HTMLSelectElement).value as PerformanceMode)}
										class={selectClass}
									>
										<option value="auto">自适应（推荐）</option>
										<option value="smooth">流畅优先</option>
										<option value="balanced">均衡模式</option>
										<option value="full">完整效果</option>
									</select>
								</div>

								<div class="flex flex-wrap items-center gap-1 text-[0.68rem]">
									<span class="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-medium">
										{tierLabels[effectiveTier]}
									</span>
									<span class="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-secondary)]">
										CPU 层级 {hardware?.cpuPerformance !== null && hardware?.cpuPerformance !== undefined ? (hardware.cpuPerformance === 0 ? "未知" : hardware.cpuPerformance) : "—"}
									</span>
									<span class="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-secondary)]">
										{hardware?.cores ?? "?"} 线程
									</span>
									<span class="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-secondary)]">
										{hardware?.memoryGb ? `~${hardware.memoryGb}GB 内存` : "内存未汇报"}
									</span>
								</div>
								<p class="text-[0.7rem] leading-relaxed text-[var(--ink-muted)]">
									{#if prefs.performanceMode === "auto"}
										优先用 cpuPerformance，缺失时用核心数与内存估算：{hardware?.reason ?? ""}
									{:else}
										已手动覆盖自适应判断
									{/if}
								</p>
							</div>

							<label class="flex items-center justify-between gap-3 py-0.5 cursor-pointer">
								<span class="min-w-0">
									<span class="block text-sm font-medium text-[var(--ink)]">毛玻璃与背景模糊</span>
									<span class="block text-[0.7rem] text-[var(--ink-muted)]">关闭 backdrop-filter，减轻滚动合成开销</span>
								</span>
								<input
									type="checkbox"
									role="switch"
									checked={prefs.glassEffect}
									on:change={(e) => updatePref("glassEffect", (e.currentTarget as HTMLInputElement).checked)}
									class="tea-switch shrink-0"
								/>
							</label>

							<label class="flex items-center justify-between gap-3 py-0.5 cursor-pointer">
								<span class="min-w-0">
									<span class="block text-sm font-medium text-[var(--ink)]">减少动画与过渡</span>
									<span class="block text-[0.7rem] text-[var(--ink-muted)]">关闭入场、页面与主题切换动画</span>
								</span>
								<input
									type="checkbox"
									role="switch"
									checked={prefs.reduceMotion}
									on:change={(e) => updatePref("reduceMotion", (e.currentTarget as HTMLInputElement).checked)}
									class="tea-switch shrink-0"
								/>
							</label>

							<div class="flex items-center justify-between gap-3 pt-2.5 border-t border-[var(--border)]">
								<div class="min-w-0">
									<label for="tea-preload-mode" class="block text-sm font-medium text-[var(--ink)]">页面预加载</label>
									<p class="text-[0.7rem] text-[var(--ink-muted)]">流畅档自动关闭后台预热</p>
								</div>
								<select
									id="tea-preload-mode"
									value={prefs.preloadMode}
									on:change={(e) => updatePref("preloadMode", (e.currentTarget as HTMLSelectElement).value as PreloadMode)}
									class={selectClass}
								>
									<option value="smart">智能预加载</option>
									<option value="hover">仅悬停 / 触碰时</option>
									<option value="off">关闭预加载</option>
								</select>
							</div>
						</div>
					{:else if activeTab === "reading"}
						<div class="space-y-3">
							<div class="flex items-center justify-between gap-3">
								<div class="min-w-0">
									<label for="tea-feed-cols" class="block text-sm font-medium text-[var(--ink)]">主页每行文章数</label>
									<p class="text-[0.7rem] text-[var(--ink-muted)]">窄屏会自动降列，避免卡片太挤</p>
								</div>
								<select
									id="tea-feed-cols"
									value={prefs.feedColumns}
									on:change={(e) => updatePref("feedColumns", (e.currentTarget as HTMLSelectElement).value as FeedColumns)}
									class={selectClass}
								>
									<option value="auto">自动（1–3 列）</option>
									<option value="1">单列（每行 1 篇）</option>
									<option value="2">每行 2 篇</option>
									<option value="3">每行 3 篇</option>
								</select>
							</div>

							<label class="flex items-center justify-between gap-3 cursor-pointer">
								<span class="min-w-0">
									<span class="block text-sm font-medium text-[var(--ink)]">显示卡片封面</span>
									<span class="block text-[0.7rem] text-[var(--ink-muted)]">关闭后主页卡片更紧凑清爽</span>
								</span>
								<input
									type="checkbox"
									role="switch"
									aria-label="显示卡片封面"
									checked={prefs.cardCovers}
									on:change={(e) => updatePref("cardCovers", (e.currentTarget as HTMLInputElement).checked)}
									class="tea-switch shrink-0"
								/>
							</label>

							<label class="flex items-center justify-between gap-3 cursor-pointer">
								<span class="min-w-0">
									<span class="block text-sm font-medium text-[var(--ink)]">显示卡片摘要</span>
									<span class="block text-[0.7rem] text-[var(--ink-muted)]">关闭后只保留标题、标签与日期</span>
								</span>
								<input
									type="checkbox"
									role="switch"
									aria-label="显示卡片摘要"
									checked={prefs.cardExcerpts}
									on:change={(e) => updatePref("cardExcerpts", (e.currentTarget as HTMLInputElement).checked)}
									class="tea-switch shrink-0"
								/>
							</label>

							<label class="flex items-center justify-between gap-3 cursor-pointer">
								<span class="min-w-0">
									<span class="block text-sm font-medium text-[var(--ink)]">显示卡片标签</span>
									<span class="block text-[0.7rem] text-[var(--ink-muted)]">关闭后列表只保留标题与摘要</span>
								</span>
								<input
									type="checkbox"
									role="switch"
									aria-label="显示卡片标签"
									checked={prefs.cardTags}
									on:change={(e) => updatePref("cardTags", (e.currentTarget as HTMLInputElement).checked)}
									class="tea-switch shrink-0"
								/>
							</label>

							<div class="pt-3 border-t border-[var(--border)] space-y-2.5">
								<div class="flex items-center justify-between gap-3">
									<label for="tea-font-size" class="text-sm font-medium text-[var(--ink)]">正文字号</label>
									<select
										id="tea-font-size"
										value={prefs.readingFontSize}
										on:change={(e) => updatePref("readingFontSize", (e.currentTarget as HTMLSelectElement).value as ReadingFontSize)}
										class={selectClass}
									>
										<option value="small">偏小（约 15px）</option>
										<option value="medium">标准（默认）</option>
										<option value="large">偏大（约 17px）</option>
										<option value="xlarge">特大（约 19px）</option>
									</select>
								</div>

								<div class="flex items-center justify-between gap-3">
									<label for="tea-line-height" class="text-sm font-medium text-[var(--ink)]">正文行距</label>
									<select
										id="tea-line-height"
										value={prefs.readingLineHeight}
										on:change={(e) => updatePref("readingLineHeight", (e.currentTarget as HTMLSelectElement).value as ReadingLineHeight)}
										class={selectClass}
									>
										<option value="compact">紧凑（1.65）</option>
										<option value="standard">标准（1.82）</option>
										<option value="loose">宽松（2.05）</option>
									</select>
								</div>

								<label class="flex items-center justify-between gap-3 pt-0.5 cursor-pointer">
									<span class="min-w-0">
										<span class="block text-sm font-medium text-[var(--ink)]">文章页专注阅读</span>
										<span class="block text-[0.7rem] text-[var(--ink-muted)]">在正文页隐藏左右侧栏，拓宽内容区</span>
									</span>
									<input
										type="checkbox"
										role="switch"
										checked={prefs.focusReading}
										on:change={(e) => updatePref("focusReading", (e.currentTarget as HTMLInputElement).checked)}
										class="tea-switch shrink-0"
									/>
								</label>
							</div>
						</div>
					{:else}
						<div class="space-y-3">
							<label class="flex items-center justify-between gap-3 cursor-pointer">
								<span class="min-w-0">
									<span class="block text-sm font-medium text-[var(--ink)]">音乐页自动播放</span>
									<span class="block text-[0.7rem] text-[var(--ink-muted)]">进入音乐页且未播放时自动开始；浏览器拦截时需手动点一次</span>
								</span>
								<input
									type="checkbox"
									role="switch"
									checked={prefs.autoPlayMusic}
									on:change={(e) => handleAutoPlayChange((e.currentTarget as HTMLInputElement).checked)}
									class="tea-switch shrink-0"
								/>
							</label>

							<label class="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border)] cursor-pointer">
								<span class="min-w-0">
									<span class="block text-sm font-medium text-[var(--ink)]">音乐页动态流体背景</span>
									<span class="block text-[0.7rem] text-[var(--ink-muted)]">关闭或流畅档位时使用静态配色渐变，减少持续 Canvas 绘制</span>
								</span>
								<input
									type="checkbox"
									role="switch"
									checked={prefs.musicDynamicBackground}
									on:change={(e) => updatePref("musicDynamicBackground", (e.currentTarget as HTMLInputElement).checked)}
									class="tea-switch shrink-0"
								/>
							</label>
						</div>
					{/if}
				</div>
			{/key}
		</div>

		<div class="flex items-center justify-between gap-3 px-4 py-2 border-t border-[var(--border)] bg-[var(--bg-subtle)]/40 shrink-0">
			<button
				type="button"
				on:click={resetDefaults}
				class="text-xs px-2 py-1 rounded-md text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--bg-subtle)] cursor-pointer"
			>
				恢复全部默认
			</button>
			<span class="text-[0.7rem] text-[var(--ink-muted)]" aria-live="polite">
				{resetNotice ? "已恢复默认" : "更改实时保存"}
			</span>
		</div>
	</div>
{/if}

<style>
	.tea-settings-popover {
		opacity: 0;
		pointer-events: none;
		transform-origin: top right;
		transform: translateY(-4px) scale(0.98);
		transition:
			opacity 140ms ease,
			transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	.tea-settings-popover.is-visible {
		opacity: 1;
		pointer-events: auto;
		transform: translateY(0) scale(1);
	}

	.tea-settings-popover:focus {
		outline: none;
	}

	.tea-tab-indicator {
		position: absolute;
		top: 0.25rem;
		bottom: 0.25rem;
		left: 0.25rem;
		width: calc((100% - 0.5rem) / 3);
		border-radius: 0.375rem;
		background: var(--surface);
		box-shadow: var(--shadow-xs);
		transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	.tea-settings-tab-panel {
		animation: teaSettingsPanelIn 180ms cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	@keyframes teaSettingsPanelIn {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	.tea-settings-trigger svg {
		transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	.tea-settings-trigger[aria-expanded="true"] svg {
		transform: rotate(60deg);
	}

	.tea-switch {
		appearance: none;
		-webkit-appearance: none;
		width: 2.15rem;
		height: 1.25rem;
		border-radius: 999px;
		background: var(--border-strong);
		position: relative;
		cursor: pointer;
		transition: background-color 160ms ease;
	}

	.tea-switch::after {
		content: "";
		position: absolute;
		top: 0.16rem;
		left: 0.16rem;
		width: 0.93rem;
		height: 0.93rem;
		border-radius: 999px;
		background: var(--surface);
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
		transition: transform 160ms ease;
	}

	.tea-switch:active {
		transform: scale(0.94);
	}

	.tea-switch:checked {
		background: var(--accent-vivid);
	}

	.tea-switch:checked::after {
		transform: translateX(0.9rem);
	}

	.tea-switch:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
</style>
