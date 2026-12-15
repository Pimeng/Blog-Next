<script lang="ts">
	import { onMount } from "svelte";
	import { getPostUrlBySlug } from "@/utils/url-utils";

	interface PostItem {
		id: string;
		data: {
			title: string;
			tags: string[];
			category?: string | null;
			published: Date | string;
			description?: string;
			pinned?: boolean;
		};
	}

	export let sortedPosts: PostItem[] = [];

	let selectedCategory = "";
	let selectedTag = "";
	let uncategorizedOnly = false;
	let keyword = "";
	let mobileTagsOpen = false;

	function syncFromUrl() {
		if (typeof window === "undefined") return;
		const params = new URLSearchParams(window.location.search);
		selectedCategory = params.get("category") || "";
		selectedTag = params.get("tag") || "";
		uncategorizedOnly = params.get("uncategorized") === "true";
	}

	function pushFilterUrl() {
		if (typeof window === "undefined") return;
		const params = new URLSearchParams();
		if (uncategorizedOnly) {
			params.set("uncategorized", "true");
		} else if (selectedCategory) {
			params.set("category", selectedCategory);
		}
		if (selectedTag) {
			params.set("tag", selectedTag);
		}
		const qs = params.toString();
		const target = qs ? `/archive/?${qs}` : "/archive/";
		window.history.replaceState({}, "", target);
	}

	function selectCategory(cat: string) {
		uncategorizedOnly = false;
		selectedCategory = selectedCategory === cat ? "" : cat;
		pushFilterUrl();
	}

	function selectTag(tag: string) {
		selectedTag = selectedTag === tag ? "" : tag;
		pushFilterUrl();
	}

	function clearFilters() {
		selectedCategory = "";
		selectedTag = "";
		uncategorizedOnly = false;
		keyword = "";
		pushFilterUrl();
	}

	function formatMonthDay(dateInput: Date | string): string {
		const d = new Date(dateInput);
		const m = String(d.getMonth() + 1).padStart(2, "0");
		const day = String(d.getDate()).padStart(2, "0");
		return `${m}-${day}`;
	}

	$: allCategories = (() => {
		const map = new Map<string, number>();
		for (const post of sortedPosts) {
			const c = (post.data.category || "").trim();
			if (c) map.set(c, (map.get(c) || 0) + 1);
		}
		return Array.from(map.entries()).sort(
			(a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
		);
	})();

	$: allTags = (() => {
		const map = new Map<string, number>();
		for (const post of sortedPosts) {
			for (const t of post.data.tags || []) {
				map.set(t, (map.get(t) || 0) + 1);
			}
		}
		return Array.from(map.entries()).sort(
			(a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
		);
	})();

	$: filteredPosts = sortedPosts
		.filter((post) => {
			if (uncategorizedOnly && (post.data.category || "").trim() !== "") {
				return false;
			}
			if (
				selectedCategory &&
				(post.data.category || "").trim() !== selectedCategory
			) {
				return false;
			}
			if (selectedTag && !(post.data.tags || []).includes(selectedTag)) {
				return false;
			}
			if (keyword.trim()) {
				const q = keyword.trim().toLowerCase();
				const haystack = [
					post.data.title,
					post.data.description || "",
					post.data.category || "",
					...(post.data.tags || []),
				]
					.join(" ")
					.toLowerCase();
				if (!haystack.includes(q)) return false;
			}
			return true;
		})
		.sort(
			(a, b) =>
				new Date(b.data.published).getTime() -
				new Date(a.data.published).getTime(),
		);

	$: groupedByYear = (() => {
		const groups = new Map<number, PostItem[]>();
		for (const post of filteredPosts) {
			const year = new Date(post.data.published).getFullYear();
			const list = groups.get(year) || [];
			list.push(post);
			groups.set(year, list);
		}
		return Array.from(groups.entries()).sort((a, b) => b[0] - a[0]);
	})();

	$: hasActiveFilter = Boolean(
		selectedCategory || selectedTag || uncategorizedOnly || keyword.trim(),
	);

	onMount(() => {
		syncFromUrl();
	});
</script>

<div class="space-y-6 sm:space-y-8 tea-reveal">
	<!-- Page Header -->
	<div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-4 pb-4 sm:pb-5 border-b border-[var(--border)]">
		<div>
			<h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
				文章归档
			</h1>
			<p class="text-sm text-[var(--ink-muted)] mt-1">
				共收录 <span class="font-mono font-semibold text-[var(--ink)]">{sortedPosts.length}</span> 篇内容，当前筛选出
				<span class="font-mono font-semibold text-[var(--accent)]">{filteredPosts.length}</span> 篇
			</p>
		</div>

		<!-- Quick Filter Input -->
		<div class="relative w-full sm:w-64">
			<input
				type="search"
				bind:value={keyword}
				placeholder="按标题或标签筛选…"
				class="w-full h-10 sm:h-9 pl-9 pr-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:outline-none focus:border-[var(--accent)] transition-colors"
			/>
			<svg
				class="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
			>
				<circle cx="11" cy="11" r="8"></circle>
				<path d="M21 21l-4.3-4.3"></path>
			</svg>
		</div>
	</div>

	<!-- Filter Panel -->
	<div class="tea-card p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
		<!-- Categories -->
		<div class="space-y-2">
			<div class="flex items-center justify-between">
				<span class="text-xs font-bold text-[var(--ink-secondary)]">分类</span>
				{#if hasActiveFilter}
					<button
						type="button"
						on:click={clearFilters}
						class="text-xs py-1 px-2 -mr-2 text-[var(--accent)] hover:underline cursor-pointer"
					>
						重置筛选
					</button>
				{/if}
			</div>
			<div class="flex flex-nowrap sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible tea-no-scrollbar py-0.5 sm:py-0">
				<button
					type="button"
					on:click={() => {
						selectedCategory = "";
						uncategorizedOnly = false;
						pushFilterUrl();
					}}
					class="tea-pill cursor-pointer shrink-0 whitespace-nowrap"
					class:tea-pill-active={!selectedCategory && !uncategorizedOnly}
					aria-pressed={!selectedCategory && !uncategorizedOnly}
				>
					全部分类
				</button>
				{#each allCategories as [cat, count]}
					<button
						type="button"
						on:click={() => selectCategory(cat)}
						class="tea-pill cursor-pointer shrink-0 whitespace-nowrap"
						class:tea-pill-active={selectedCategory === cat}
						aria-pressed={selectedCategory === cat}
					>
						<span>{cat}</span>
						<span class="font-mono text-[0.68rem] opacity-75">{count}</span>
					</button>
				{/each}
			</div>
		</div>

		<!-- Tags (collapsible on mobile so timeline stays above the fold) -->
		{#if allTags.length > 0}
			<div class="space-y-2 pt-3 border-t border-[var(--border)]">
				<div class="flex items-center justify-between gap-2">
					<div class="flex items-center gap-2 min-w-0">
						<span class="text-xs font-bold text-[var(--ink-secondary)] shrink-0">标签</span>
						{#if selectedTag && !mobileTagsOpen}
							<button
								type="button"
								on:click={() => selectTag(selectedTag)}
								class="sm:hidden text-xs font-mono px-2.5 py-1 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] cursor-pointer truncate"
							>
								#{selectedTag} ×
							</button>
						{/if}
					</div>
					<button
						type="button"
						on:click={() => (mobileTagsOpen = !mobileTagsOpen)}
						aria-expanded={mobileTagsOpen}
						class="sm:hidden inline-flex items-center gap-1 py-1 px-2 -mr-2 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
					>
						<span>{mobileTagsOpen ? "收起标签" : `展开全部 (${allTags.length})`}</span>
						<svg
							class="w-3.5 h-3.5 transition-transform duration-200"
							class:rotate-180={mobileTagsOpen}
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
						>
							<path d="M6 9l6 6 6-6" />
						</svg>
					</button>
				</div>
				<div
					class="flex-wrap gap-1.5"
					class:flex={mobileTagsOpen}
					class:hidden={!mobileTagsOpen}
					class:sm:flex={true}
				>
					{#each allTags as [tag, count]}
						<button
							type="button"
							on:click={() => selectTag(tag)}
							class="text-xs font-mono px-2.5 py-1.5 sm:py-1 rounded-md border transition-colors cursor-pointer"
							aria-pressed={selectedTag === tag}
							class:bg-[var(--accent-soft)]={selectedTag === tag}
							class:text-[var(--accent)]={selectedTag === tag}
							class:border-[var(--accent-border)]={selectedTag === tag}
							class:bg-[var(--bg-subtle)]={selectedTag !== tag}
							class:text-[var(--ink-secondary)]={selectedTag !== tag}
							class:border-[var(--border)]={selectedTag !== tag}
						>
							#{tag}
							<span class="opacity-65 ml-0.5">{count}</span>
						</button>
					{/each}
				</div>
			</div>
		{/if}
	</div>

	<!-- Timeline List -->
	{#if groupedByYear.length === 0}
		<div class="tea-card p-12 text-center">
			<p class="text-base font-semibold text-[var(--ink)] mb-1">没有匹配的文章</p>
			<p class="text-xs text-[var(--ink-muted)] mb-4">试试切换分类、标签或清空关键词</p>
			<button
				type="button"
				on:click={clearFilters}
				class="tea-pill tea-pill-active cursor-pointer"
			>
				查看全部文章
			</button>
		</div>
	{:else}
		<div class="space-y-8">
			{#each groupedByYear as [year, posts]}
				<section>
					<div class="flex items-baseline gap-3 mb-3">
						<h2 class="font-mono text-2xl font-bold text-[var(--ink)] tracking-tight">
							{year}
						</h2>
						<span class="font-mono text-xs text-[var(--ink-muted)]">
							{posts.length} 篇
						</span>
						<div class="flex-1 h-px bg-[var(--border)]"></div>
					</div>

					<div class="tea-card divide-y divide-[var(--border)] overflow-hidden">
						{#each posts as post}
							<a
								href={getPostUrlBySlug(post.id)}
								class="group flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 px-3.5 py-3 sm:px-5 sm:py-3.5 hover:bg-[var(--surface-hover)] transition-colors"
							>
								<div class="flex items-baseline gap-3 sm:gap-4 min-w-0">
									<time class="font-mono text-xs text-[var(--ink-muted)] shrink-0">
										{formatMonthDay(post.data.published)}
									</time>
									<span class="text-[0.94rem] sm:text-[0.96rem] font-semibold leading-snug text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors line-clamp-2 sm:truncate">
										{post.data.title}
									</span>
								</div>

								<div class="flex items-center gap-2 shrink-0 pl-12 sm:pl-0">
									{#if post.data.category}
										<span class="text-[0.72rem] px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
											{post.data.category}
										</span>
									{/if}
									{#each (post.data.tags || []).slice(0, 2) as tag}
										<span class="hidden md:inline text-[0.7rem] font-mono text-[var(--ink-muted)]">
											#{tag}
										</span>
									{/each}
								</div>
							</a>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	{/if}
</div>
