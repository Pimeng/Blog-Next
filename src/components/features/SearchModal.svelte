<script lang="ts">
	import { onDestroy, onMount, tick } from "svelte";
	import { keepFocusInDialog } from "@/utils/dialog-focus";
	import {
		ensurePagefind,
		fetchPostMeta,
		type MetaPost,
		type SearchMode,
		type SearchResultItem,
		searchPosts,
		toRecentSearchItems,
	} from "@/utils/search-engine";
	import { portal } from "@/utils/svelte-portal";

	let open = false;
	let visible = false;
	let query = "";
	let results: SearchResultItem[] = [];
	let metaPosts: MetaPost[] = [];
	let loading = false;
	let hasSearched = false;
	let activeIdx = 0;
	let mode: SearchMode = "meta";
	let inputEl: HTMLInputElement;
	let dialog: HTMLElement;
	let previousFocus: HTMLElement | null = null;
	let debounceTimer: ReturnType<typeof setTimeout>;
	let searchVersion = 0;
	let submitPending = false;

	async function ensureMeta() {
		if (metaPosts.length > 0) return;
		metaPosts = await fetchPostMeta();
	}

	async function openModal() {
		if (open) return;
		previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		open = true;
		await tick();
		requestAnimationFrame(() => {
			visible = true;
			inputEl?.focus();
		});
		void ensureMeta();
		void ensurePagefind();
	}

	function closeModal() {
		if (!open) return;
		clearTimeout(debounceTimer);
		searchVersion++;
		visible = false;
		previousFocus?.focus({ preventScroll: true });
		setTimeout(() => {
			open = false;
			loading = false;
			query = "";
			results = [];
			hasSearched = false;
			activeIdx = 0;
		}, 180);
	}

	async function runSearch(raw: string, version: number) {
		const q = raw.trim();
		if (!q) {
			loading = false;
			results = [];
			hasSearched = false;
			activeIdx = 0;
			return;
		}

		loading = true;
		hasSearched = true;
		activeIdx = 0;

		try {
			const res = await searchPosts(q, 12);
			if (version !== searchVersion) return;
			mode = res.mode;
			results = res.results;
			if (submitPending && results.length && document.activeElement === inputEl) {
				navigateTo(results[0].url);
				return;
			}
			if (mode === "meta" && metaPosts.length === 0) {
				void ensureMeta();
			}
		} catch {
			if (version === searchVersion) results = [];
		} finally {
			if (version === searchVersion) loading = false;
		}
	}

	function handleInput() {
		clearTimeout(debounceTimer);
		const version = ++searchVersion;
		submitPending = false;
		loading = true;
		debounceTimer = setTimeout(() => runSearch(query, version), 150);
	}

	function navigateTo(href: string) {
		closeModal();
		// Trigger a real anchor click so Astro ClientRouter handles SPA transition seamlessly
		const a = document.createElement("a");
		a.href = href;
		a.style.display = "none";
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
	}

	$: displayItems = hasSearched ? results : toRecentSearchItems(metaPosts, 6);

	function handleGlobalKeydown(e: KeyboardEvent) {
		if (e.isComposing || document.getElementById("tea-mobile-drawer")?.dataset.open === "true") return;
		const isTyping =
			document.activeElement instanceof HTMLInputElement ||
			document.activeElement instanceof HTMLTextAreaElement ||
			(document.activeElement as HTMLElement)?.isContentEditable;

		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
			e.preventDefault();
			open ? closeModal() : openModal();
			return;
		}

		if (
			!open &&
			e.key === "/" &&
			!e.ctrlKey &&
			!e.metaKey &&
			!e.altKey &&
			!isTyping
		) {
			e.preventDefault();
			openModal();
			return;
		}

		if (!visible) return;

		if (e.key === "Tab") {
			keepFocusInDialog(dialog, e);
		} else if (e.key === "Escape") {
			e.preventDefault();
			closeModal();
		} else if (e.target !== inputEl) {
			return;
		} else if (loading) {
			if (e.key === "Enter") {
				e.preventDefault();
				submitPending = true;
			}
		} else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			if (displayItems.length > 0) {
				const delta = e.key === "ArrowDown" ? 1 : -1;
				activeIdx = (activeIdx + delta + displayItems.length) % displayItems.length;
				dialog.querySelectorAll("a")[activeIdx]?.scrollIntoView({ block: "nearest" });
			}
		} else if (e.key === "Enter" && displayItems[activeIdx]) {
			e.preventDefault();
			navigateTo(displayItems[activeIdx].url);
		}
	}

	onMount(() => {
		window.addEventListener("keydown", handleGlobalKeydown);
		(window as Window & { __teaOpenSearch?: () => Promise<void> }).__teaOpenSearch =
			openModal;
	});

	onDestroy(() => {
		if (typeof window === "undefined") return;
		window.removeEventListener("keydown", handleGlobalKeydown);
	});
</script>

<!-- Navbar Trigger Button -->
<button
	type="button"
	on:click={openModal}
	aria-label="搜索文章"
	title="搜索 (按 / 或 Ctrl+K)"
	class="h-9 px-2.5 rounded-lg border border-transparent hover:border-[var(--border)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
>
	<svg
		class="w-4 h-4"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		<circle cx="11" cy="11" r="8"></circle>
		<path d="M21 21l-4.3-4.3"></path>
	</svg>
	<span class="hidden lg:inline text-xs text-[var(--ink-muted)]">搜索</span>
	<kbd
		class="hidden lg:inline-block font-mono text-[0.65rem] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border)] text-[var(--ink-muted)]"
	>
		/
	</kbd>
</button>

{#if open}
	<!-- svelte-ignore a11y-click-events-have-key-events -->
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div
		use:portal
		on:click={closeModal}
		class="tea-search-backdrop fixed inset-0 z-[100] flex items-start justify-center pt-[10vh] sm:pt-[13vh] px-4"
		class:is-visible={visible}
	>
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div
			bind:this={dialog}
			role="dialog"
			tabindex="-1"
			aria-modal="true"
			aria-label="站内搜索"
			on:click|stopPropagation
			class="tea-search-dialog w-full max-w-xl rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-md)] overflow-hidden flex flex-col max-h-[72vh]"
			class:is-visible={visible}
		>
			<!-- Input Header -->
			<div class="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border)]">
				<svg
					class="w-4.5 h-4.5 text-[var(--accent)] shrink-0"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
				>
					<circle cx="11" cy="11" r="8"></circle>
					<path d="M21 21l-4.3-4.3"></path>
				</svg>
				<input
					bind:this={inputEl}
					type="search"
					bind:value={query}
					on:input={handleInput}
					aria-label="搜索关键词"
					placeholder="输入关键词搜索文章…"
					class="min-w-0 flex-1 bg-transparent text-base text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
				/>
				<button
					type="button"
					on:click={closeModal}
					aria-label="关闭搜索"
					class="shrink-0 px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
				>
					<span class="sm:hidden">取消</span>
					<kbd class="hidden sm:inline">Esc</kbd>
				</button>
			</div>

			<!-- Results Body -->
			<div class="overflow-y-auto p-2 flex-1">
				{#if loading}
					<div class="py-10 flex items-center justify-center gap-2 text-xs text-[var(--ink-muted)]">
						<span class="w-3.5 h-3.5 rounded-full border-2 border-[var(--accent-vivid)] border-t-transparent animate-spin"></span>
						<span>正在检索…</span>
					</div>
				{:else if hasSearched && displayItems.length === 0}
					<div class="py-10 text-center space-y-1">
						<p class="text-sm font-medium text-[var(--ink)]">
							没有找到与 “{query}” 相关的内容
						</p>
						<p class="text-xs text-[var(--ink-muted)]">
							试试换一个更短的关键词
						</p>
					</div>
				{:else if displayItems.length > 0}
					<div class="px-2.5 pt-1 pb-1.5 flex items-center justify-between text-[0.7rem] text-[var(--ink-muted)]">
						<span>
							{hasSearched ? `找到 ${displayItems.length} 条结果` : "最近文章"}
						</span>
						{#if hasSearched}
							<span class="font-mono">
								{mode === "pagefind" ? "全文索引" : "标题索引"}
							</span>
						{/if}
					</div>

					<div class="space-y-0.5">
						{#each displayItems as item, idx}
							<a
								href={item.url}
								on:click|preventDefault={() => navigateTo(item.url)}
								on:mouseenter={() => (activeIdx = idx)}
								class="block px-3 py-2.5 rounded-xl transition-colors"
								class:bg-[var(--accent-soft)]={idx === activeIdx}
							>
								<div class="flex items-center justify-between gap-2">
									<span
										class="text-sm font-semibold truncate transition-colors"
										class:text-[var(--accent)]={idx === activeIdx}
										class:text-[var(--ink)]={idx !== activeIdx}
									>
										{item.title}
									</span>
									{#if item.date}
										<span class="font-mono text-[0.7rem] text-[var(--ink-muted)] shrink-0">
											{item.date}
										</span>
									{/if}
								</div>
								{#if item.excerpt}
									<p class="text-xs text-[var(--ink-secondary)] line-clamp-1 mt-0.5 [&_mark]:bg-[var(--accent-soft-hover)] [&_mark]:text-[var(--accent)] [&_mark]:px-0.5 [&_mark]:rounded">
										{@html item.excerpt}
									</p>
								{/if}
							</a>
						{/each}
					</div>
				{/if}
			</div>

			<!-- Footer Keyboard Hints -->
			<div class="px-4 py-2 border-t border-[var(--border)] bg-[var(--bg-subtle)]/60 hidden sm:flex items-center justify-between text-[0.7rem] text-[var(--ink-muted)]">
				<div class="flex items-center gap-3">
					<span class="inline-flex items-center gap-1">
						<kbd class="px-1 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] font-mono">↑↓</kbd>
						选择
					</span>
					<span class="inline-flex items-center gap-1">
						<kbd class="px-1 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] font-mono">↵</kbd>
						打开
					</span>
				</div>
				<span>按 <kbd>Ctrl + K</kbd> 或 <kbd>/</kbd> 搜索</span>
			</div>
		</div>
	</div>
{/if}

<style>
	.tea-search-backdrop {
		background-color: rgba(12, 10, 9, 0);
		backdrop-filter: blur(0px);
		transition:
			background-color 180ms ease,
			backdrop-filter 180ms ease;
	}

	.tea-search-backdrop.is-visible {
		background-color: rgba(12, 10, 9, 0.52);
		backdrop-filter: blur(6px);
	}

	.tea-search-dialog {
		opacity: 0;
		transform: translateY(-10px) scale(0.96);
		transition:
			opacity 180ms ease,
			transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
	}

	.tea-search-dialog.is-visible {
		opacity: 1;
		transform: translateY(0) scale(1);
	}
</style>
