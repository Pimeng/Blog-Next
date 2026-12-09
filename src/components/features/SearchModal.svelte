<script lang="ts">
	import { onDestroy, onMount, tick } from "svelte";

	interface SearchResult {
		url: string;
		title: string;
		excerpt: string;
		date?: string;
		category?: string;
	}

	interface MetaPost {
		id: string;
		title: string;
		description?: string;
		published: number;
		category?: string;
	}

	let open = false;
	let visible = false;
	let query = "";
	let results: SearchResult[] = [];
	let metaPosts: MetaPost[] = [];
	let loading = false;
	let hasSearched = false;
	let activeIdx = 0;
	let mode: "pagefind" | "meta" = "meta";
	let inputEl: HTMLInputElement;
	let debounceTimer: ReturnType<typeof setTimeout>;
	let pagefindTried = false;

	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.parentNode?.removeChild(node);
			},
		};
	}

	function formatDate(ts: number): string {
		const d = new Date(ts);
		return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
	}

	async function ensurePagefind() {
		if (pagefindTried) return;
		pagefindTried = true;
		if ((window as any).pagefind) return;
		try {
			const scriptUrl = "/pagefind/pagefind.js";
			const res = await fetch(scriptUrl, { method: "HEAD" });
			if (!res.ok) return;
			const pf = await import(/* @vite-ignore */ scriptUrl);
			await pf.options({ excerptLength: 22 });
			(window as any).pagefind = pf;
		} catch {
			// Fallback to meta index in dev mode
		}
	}

	async function ensureMeta() {
		if (metaPosts.length > 0) return;
		try {
			const res = await fetch("/api/allPostMeta.json");
			if (res.ok) {
				metaPosts = await res.json();
			}
		} catch {
			// ignore
		}
	}

	async function openModal() {
		if (open) return;
		open = true;
		await tick();
		requestAnimationFrame(() => {
			visible = true;
			inputEl?.focus();
		});
		ensureMeta();
		ensurePagefind();
	}

	function closeModal() {
		if (!open) return;
		visible = false;
		setTimeout(() => {
			open = false;
			query = "";
			results = [];
			hasSearched = false;
			activeIdx = 0;
		}, 180);
	}

	async function runSearch(raw: string) {
		const q = raw.trim();
		if (!q) {
			results = [];
			hasSearched = false;
			activeIdx = 0;
			return;
		}

		loading = true;
		hasSearched = true;
		activeIdx = 0;

		try {
			await ensurePagefind();
			const pf = (window as any).pagefind;
			if (pf && typeof pf.search === "function") {
				mode = "pagefind";
				const response = await pf.search(q);
				const items = await Promise.all(
					response.results.slice(0, 12).map((r: any) => r.data()),
				);
				results = items.map((item: any) => ({
					url: item.url,
					title: item.meta?.title || item.url,
					excerpt: item.excerpt || "",
				}));
			} else {
				mode = "meta";
				await ensureMeta();
				const lower = q.toLowerCase();
				results = metaPosts
					.filter((p) =>
						`${p.title} ${p.description || ""} ${p.category || ""}`
							.toLowerCase()
							.includes(lower),
					)
					.slice(0, 12)
					.map((p) => ({
						url: `/posts/${p.id.replace(/\.(md|mdx)$/i, "")}/`,
						title: p.title,
						excerpt: p.description || "",
						date: formatDate(p.published),
						category: p.category,
					}));
			}
		} catch {
			results = [];
		} finally {
			loading = false;
		}
	}

	function handleInput() {
		clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => runSearch(query), 150);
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

	$: displayItems = hasSearched
		? results
		: metaPosts.slice(0, 6).map((p) => ({
				url: `/posts/${p.id.replace(/\.(md|mdx)$/i, "")}/`,
				title: p.title,
				excerpt: p.description || "",
				date: formatDate(p.published),
				category: p.category,
			}));

	function handleGlobalKeydown(e: KeyboardEvent) {
		const isTyping =
			document.activeElement instanceof HTMLInputElement ||
			document.activeElement instanceof HTMLTextAreaElement ||
			(document.activeElement as HTMLElement)?.isContentEditable;

		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
			e.preventDefault();
			open ? closeModal() : openModal();
			return;
		}

		if (!open && e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping) {
			e.preventDefault();
			openModal();
			return;
		}

		if (!open) return;

		if (e.key === "Escape") {
			e.preventDefault();
			closeModal();
		} else if (e.key === "ArrowDown") {
			e.preventDefault();
			if (displayItems.length > 0) {
				activeIdx = (activeIdx + 1) % displayItems.length;
			}
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			if (displayItems.length > 0) {
				activeIdx = (activeIdx - 1 + displayItems.length) % displayItems.length;
			}
		} else if (e.key === "Enter" && displayItems[activeIdx]) {
			e.preventDefault();
			navigateTo(displayItems[activeIdx].url);
		}
	}

	onMount(() => {
		window.addEventListener("keydown", handleGlobalKeydown);
		(window as any).__teaOpenSearch = openModal;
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
					placeholder="搜索文章标题、正文、命令或标签…"
					class="flex-1 bg-transparent text-sm sm:text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:outline-none"
				/>
				<button
					type="button"
					on:click={closeModal}
					class="px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--bg-subtle)] font-mono text-[0.68rem] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
				>
					ESC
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
			<div class="px-4 py-2 border-t border-[var(--border)] bg-[var(--bg-subtle)]/60 flex items-center justify-between text-[0.7rem] text-[var(--ink-muted)]">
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
				<span>Ctrl+K / / 随时唤起</span>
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
