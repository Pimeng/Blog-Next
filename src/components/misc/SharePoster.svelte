<script lang="ts">
import { onMount } from "svelte";
import Icon from "@/components/common/Icon.svelte";
import { portal } from "@/utils/svelte-portal";
import I18nKey from "../../i18n/i18nKey";
import { i18n } from "../../i18n/translation";
import { generateSharePoster } from "./share-poster/poster-renderer";
import { detectSiteTheme, type PosterTheme } from "./share-poster/poster-theme";

export let title: string;
export let author: string;
export let description = "";
export let pubDate: string;
export let coverImage: string | null = null;
export let url: string;
export let siteTitle: string;
export let avatar: string | null = null;

let showModal = false;
let modalOpen = false;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let posterImage: string | null = null;
let generating = false;
let posterTheme: PosterTheme = "dark";
let cachedPosters: Partial<Record<PosterTheme, string>> = {};
let copied = false;

onMount(() => {
	posterTheme = detectSiteTheme();
});

async function openAndGenerate() {
	if (closeTimer) {
		clearTimeout(closeTimer);
		closeTimer = null;
	}
	posterTheme = detectSiteTheme();
	showModal = true;
	modalOpen = false;
	requestAnimationFrame(() => {
		requestAnimationFrame(() => {
			if (showModal) {
				modalOpen = true;
			}
		});
	});
	await renderPoster(posterTheme);
}

async function togglePosterTheme() {
	const next: PosterTheme = posterTheme === "dark" ? "light" : "dark";
	posterTheme = next;
	await renderPoster(next);
}

async function renderPoster(theme: PosterTheme) {
	const cached = cachedPosters[theme];
	if (cached) {
		posterImage = cached;
		generating = false;
		return;
	}

	generating = true;
	posterImage = null;

	try {
		const dataUrl = await generateSharePoster({
			theme,
			title,
			author,
			description,
			pubDate,
			coverImage,
			url,
			siteTitle,
			avatar,
			authorLabel: i18n(I18nKey.author),
			scanToReadLabel: i18n(I18nKey.scanToRead),
		});
		cachedPosters[theme] = dataUrl;
		if (posterTheme === theme) {
			posterImage = dataUrl;
		}
	} catch (error) {
		console.error("Failed to generate poster:", error);
	} finally {
		generating = false;
	}
}

function downloadPoster() {
	if (posterImage) {
		const a = document.createElement("a");
		a.href = posterImage;
		a.download = `poster-${title.replace(/\s+/g, "-")}.png`;
		a.click();
	}
}

function closeModal() {
	if (!showModal) return;
	modalOpen = false;
	if (closeTimer) clearTimeout(closeTimer);
	closeTimer = setTimeout(() => {
		showModal = false;
		closeTimer = null;
	}, 220);
}

function handleKeydown(e: KeyboardEvent) {
	if (showModal && e.key === "Escape") {
		closeModal();
	}
}

function copyLink() {
	navigator.clipboard.writeText(url);
	copied = true;
	setTimeout(() => {
		copied = false;
	}, 2000);
}
</script>

<svelte:window on:keydown={handleKeydown} />

<!-- Trigger Button -->
<button
	type="button"
	class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
	on:click={openAndGenerate}
	aria-label="Generate Share Poster"
>
	<Icon icon="material-symbols:share" size="sm" />
	<span>{i18n(I18nKey.shareArticle)}</span>
</button>

<!-- Tea House Modal -->
{#if showModal}
	<!-- svelte-ignore a11y-click-events-have-key-events -->
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div
		use:portal
		class="tea-poster-backdrop fixed inset-0 z-9999 flex items-center justify-center p-4"
		class:is-open={modalOpen}
		on:click={closeModal}
	>
		<div
			role="dialog"
			aria-modal="true"
			aria-label={i18n(I18nKey.shareArticle)}
			class="tea-poster-dialog w-full max-w-[440px] max-h-[92dvh] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-md)] overflow-hidden flex flex-col"
			class:is-open={modalOpen}
			on:click={(e) => e.stopPropagation()}
		>
			<!-- Modal Header -->
			<div class="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface)]">
				<div class="flex items-center gap-2.5 min-w-0">
					<span class="w-1 h-4 rounded-full bg-[var(--accent-vivid)] shrink-0"></span>
					<span class="text-sm font-bold text-[var(--ink)] truncate">
						{i18n(I18nKey.shareArticle)}
					</span>
				</div>
				<div class="flex items-center gap-1.5 shrink-0">
					<button
						type="button"
						on:click={togglePosterTheme}
						class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[0.72rem] font-medium text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] transition-colors cursor-pointer"
						title="切换海报明暗主题"
					>
						{#if posterTheme === "dark"}
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
							</svg>
						{:else}
							<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
								<circle cx="12" cy="12" r="4" />
								<path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
							</svg>
						{/if}
						<span>{posterTheme === "dark" ? "暗色海报" : "亮色海报"}</span>
					</button>
					<button
						type="button"
						on:click={closeModal}
						aria-label="关闭"
						class="w-7 h-7 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] flex items-center justify-center transition-colors cursor-pointer"
					>
						<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M18 6 6 18M6 6l12 12" />
						</svg>
					</button>
				</div>
			</div>

			<!-- Poster Preview Area -->
			<div class="p-5 flex-1 overflow-y-auto flex justify-center items-center bg-[var(--bg)] min-h-[260px]">
				{#if posterImage}
					<img
						src={posterImage}
						alt="Poster"
						class="max-w-full h-auto rounded-xl border border-[var(--border)] shadow-[var(--shadow-md)]"
					/>
				{:else}
					<div class="flex flex-col items-center gap-3 py-10">
						<div
							class="w-7 h-7 border-2 border-[var(--border-strong)] rounded-full animate-spin"
							style="border-top-color: var(--accent-vivid);"
						></div>
						<span class="text-xs text-[var(--ink-muted)]">
							{i18n(I18nKey.generatingPoster)}
						</span>
					</div>
				{/if}
			</div>

			<!-- Modal Footer Actions -->
			<div class="p-4 border-t border-[var(--border)] bg-[var(--surface)] grid grid-cols-2 gap-2.5">
				<button
					type="button"
					class="py-2.5 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
					on:click={copyLink}
				>
					{#if copied}
						<Icon icon="material-symbols:check" size="sm" />
						<span>{i18n(I18nKey.copied)}</span>
					{:else}
						<Icon icon="material-symbols:link" size="sm" />
						<span>{i18n(I18nKey.copyLink)}</span>
					{/if}
				</button>
				<button
					type="button"
					class="py-2.5 px-3 rounded-xl bg-[var(--accent-vivid)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 shadow-[var(--shadow-xs)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
					on:click={downloadPoster}
					disabled={!posterImage || generating}
				>
					<Icon icon="material-symbols:download" size="sm" />
					<span>{i18n(I18nKey.savePoster)}</span>
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	:global(.tea-poster-backdrop) {
		background-color: rgba(0, 0, 0, 0);
		backdrop-filter: blur(0px);
		-webkit-backdrop-filter: blur(0px);
		opacity: 0;
		pointer-events: none;
		transition:
			opacity 0.22s cubic-bezier(0.22, 1, 0.36, 1),
			background-color 0.22s cubic-bezier(0.22, 1, 0.36, 1),
			backdrop-filter 0.22s cubic-bezier(0.22, 1, 0.36, 1);
	}

	:global(.tea-poster-backdrop.is-open) {
		background-color: rgba(0, 0, 0, 0.65);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		opacity: 1;
		pointer-events: auto;
	}

	:global(.tea-poster-dialog) {
		opacity: 0;
		transform: translate3d(0, 14px, 0) scale(0.94);
		transition:
			opacity 0.22s cubic-bezier(0.22, 1, 0.36, 1),
			transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
		will-change: transform, opacity;
	}

	:global(.tea-poster-dialog.is-open) {
		opacity: 1;
		transform: translate3d(0, 0, 0) scale(1);
	}
</style>
