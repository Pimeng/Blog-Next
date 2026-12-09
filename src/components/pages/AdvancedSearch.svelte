<script lang="ts">
	import { onMount } from "svelte";

	export let title = "搜索";

	interface SearchResult {
		url: string;
		title: string;
		excerpt: string;
		category?: string;
		date?: string;
	}

	interface MetaPost {
		id: string;
		title: string;
		description?: string;
		published: number;
		category?: string;
	}

	let query = "";
	let results: SearchResult[] = [];
	let loading = false;
	let hasSearched = false;
	let mode: "pagefind" | "meta" = "meta";
	let metaPosts: MetaPost[] = [];
	let inputEl: HTMLInputElement;
	let debounceTimer: ReturnType<typeof setTimeout>;

	async function ensureMetaLoaded() {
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

	function formatDate(ts: number): string {
		const d = new Date(ts);
		return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
	}

	async function performSearch(raw: string) {
		const q = raw.trim();
		if (!q) {
			results = [];
			hasSearched = false;
			return;
		}

		loading = true;
		hasSearched = true;

		try {
			const pf = (window as any).pagefind;
			if (pf && typeof pf.search === "function") {
				mode = "pagefind";
				const response = await pf.search(q);
				const items = await Promise.all(
					response.results.slice(0, 20).map((r: any) => r.data()),
				);
				results = items.map((item: any) => ({
					url: item.url,
					title: item.meta?.title || item.url,
					excerpt: item.excerpt || "",
				}));
			} else {
				mode = "meta";
				await ensureMetaLoaded();
				const lower = q.toLowerCase();
				results = metaPosts
					.filter((p) => {
						const text = `${p.title} ${p.description || ""} ${p.category || ""}`.toLowerCase();
						return text.includes(lower);
					})
					.map((p) => ({
						url: `/posts/${p.id.replace(/\.(md|mdx)$/i, "")}/`,
						title: p.title,
						excerpt: p.description || "",
						category: p.category,
						date: formatDate(p.published),
					}));
			}
		} catch (e) {
			console.warn("Search error:", e);
			results = [];
		} finally {
			loading = false;
		}
	}

	function handleInput() {
		clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => {
			if (typeof window !== "undefined") {
				const url = new URL(window.location.href);
				if (query.trim()) {
					url.searchParams.set("q", query.trim());
				} else {
					url.searchParams.delete("q");
				}
				window.history.replaceState({}, "", url.toString());
			}
			performSearch(query);
		}, 180);
	}

	onMount(() => {
		const params = new URLSearchParams(window.location.search);
		const initial = params.get("q") || "";
		if (initial) {
			query = initial;
			performSearch(initial);
		} else {
			ensureMetaLoaded();
		}

		window.addEventListener("pagefindready", () => {
			if (query.trim()) performSearch(query);
		});

		setTimeout(() => inputEl?.focus(), 60);
	});
</script>

<div class="space-y-6 tea-reveal">
	<div class="pb-5 border-b border-[var(--border)]">
		<h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
			{title}
		</h1>
		<p class="text-sm text-[var(--ink-muted)] mt-1">
			检索茶馆中的所有文章标题、正文与笔记
		</p>
	</div>

	<!-- Search Box -->
	<div class="relative">
		<input
			bind:this={inputEl}
			type="search"
			bind:value={query}
			on:input={handleInput}
			placeholder="输入关键词开始搜索，例如：抓包、Phira、Python、镜像源…"
			class="w-full h-12 pl-12 pr-4 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] shadow-[var(--shadow-xs)] focus:outline-none focus:border-[var(--accent)] transition-colors"
		/>
		<svg
			class="w-5 h-5 text-[var(--ink-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
		>
			<circle cx="11" cy="11" r="8"></circle>
			<path d="M21 21l-4.3-4.3"></path>
		</svg>
	</div>

	<!-- Results -->
	{#if loading}
		<div class="py-12 flex items-center justify-center gap-2 text-sm text-[var(--ink-muted)]">
			<span class="w-4 h-4 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin"></span>
			<span>正在检索…</span>
		</div>
	{:else if hasSearched && results.length === 0}
		<div class="tea-card p-10 text-center">
			<p class="text-base font-semibold text-[var(--ink)] mb-1">
				未找到与 “{query}” 相关的内容
			</p>
			<p class="text-xs text-[var(--ink-muted)]">
				试试换一个更短的关键词，或直接浏览 <a href="/archive/" class="text-[var(--accent)] hover:underline">文章归档</a>
			</p>
		</div>
	{:else if results.length > 0}
		<div class="space-y-3">
			<div class="flex items-center justify-between text-xs text-[var(--ink-muted)]">
				<span>
					找到 <strong class="font-mono text-[var(--accent)]">{results.length}</strong> 条结果
				</span>
				<span class="font-mono uppercase text-[0.68rem]">
					{mode === "pagefind" ? "Pagefind 全文索引" : "标题与摘要索引"}
				</span>
			</div>

			{#each results as item}
				<a
					href={item.url}
					class="tea-card tea-card-interactive block p-5 group"
				>
					<div class="flex items-center justify-between gap-2 mb-1.5">
						<h2 class="text-base font-bold text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
							{item.title}
						</h2>
						{#if item.date}
							<span class="font-mono text-xs text-[var(--ink-muted)] shrink-0">
								{item.date}
							</span>
						{/if}
					</div>
					{#if item.excerpt}
						<p class="text-sm text-[var(--ink-secondary)] leading-relaxed line-clamp-2 [&_mark]:bg-[var(--accent-soft)] [&_mark]:text-[var(--accent)] [&_mark]:px-0.5 [&_mark]:rounded">
							{@html item.excerpt}
						</p>
					{/if}
				</a>
			{/each}
		</div>
	{:else if metaPosts.length > 0}
		<div class="space-y-3 pt-2">
			<div class="text-xs font-bold text-[var(--ink-secondary)]">最近文章</div>
			<div class="tea-card divide-y divide-[var(--border)] overflow-hidden">
				{#each metaPosts.slice(0, 6) as p}
					<a
						href={`/posts/${p.id.replace(/\.(md|mdx)$/i, "")}/`}
						class="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--surface-hover)] transition-colors"
					>
						<span class="text-sm font-medium text-[var(--ink)] truncate">
							{p.title}
						</span>
						<span class="font-mono text-xs text-[var(--ink-muted)] shrink-0">
							{formatDate(p.published)}
						</span>
					</a>
				{/each}
			</div>
		</div>
	{/if}
</div>
