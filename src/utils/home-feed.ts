type SortMode = "latest" | "oldest" | "views" | "views-asc";

export function initHomeFeed(): void {
	const stream = document.getElementById("tea-post-stream");
	const catBar = document.getElementById("tea-cat-filters");
	const sortControl = document.getElementById("tea-sort-control");
	const sortTrigger = document.getElementById("tea-sort-trigger");
	const sortMenu = document.getElementById("tea-sort-menu");
	const sortLabel = document.getElementById("tea-sort-label");
	const sentinel = document.getElementById("tea-feed-sentinel");
	const statusEl = document.getElementById("tea-feed-status");

	if (
		!stream ||
		!catBar ||
		!sortControl ||
		!sortTrigger ||
		!sortMenu ||
		!sortLabel ||
		!sentinel ||
		!statusEl ||
		stream.dataset.bound === "true"
	) {
		return;
	}
	stream.dataset.bound = "true";

	const BATCH_SIZE = Number(stream.dataset.batchSize || 6);
	const cards = Array.from(
		stream.querySelectorAll<HTMLElement>("[data-post-card]"),
	);
	let activeCategory = "";
	let activeSort: SortMode = "latest";
	let visibleLimit = BATCH_SIZE;
	const viewsCache = new Map<string, number>();

	function getMatchingCards(): HTMLElement[] {
		return cards.filter(
			(c) => !activeCategory || (c.dataset.category || "") === activeCategory,
		);
	}

	const applyVisibility = () => {
		const matching = getMatchingCards();
		const matchSet = new Set(matching);
		let shown = 0;
		const newlyRevealed: HTMLElement[] = [];

		cards.forEach((card) => {
			if (!matchSet.has(card)) {
				card.classList.add("hidden");
				return;
			}
			if (shown < visibleLimit) {
				const wasHidden = card.classList.contains("hidden");
				card.classList.remove("hidden");
				if (wasHidden) {
					card.style.setProperty("--stagger", String(shown % BATCH_SIZE));
					card.classList.remove("tea-card-enter");
					newlyRevealed.push(card);
				}
				shown += 1;
			} else {
				card.classList.add("hidden");
			}
		});

		if (newlyRevealed.length > 0) {
			requestAnimationFrame(() => {
				for (const card of newlyRevealed) card.classList.add("tea-card-enter");
			});
		}

		if (matching.length === 0) {
			statusEl.textContent = "该分类下暂无文章";
		} else if (shown >= matching.length) {
			statusEl.textContent = `已全部加载 · 共 ${matching.length} 篇`;
		} else {
			statusEl.textContent = `下滑加载更多（${shown} / ${matching.length}）`;
		}

		window.FireflyUmamiStats?.init(stream);
	};

	async function fetchViewsForAllCards(): Promise<void> {
		const statsApi = window.FireflyUmamiStats;
		await Promise.all(
			cards.map(async (card) => {
				const postPath = card.dataset.postPath || "";
				if (!postPath || viewsCache.has(postPath)) return;

				const statVal = card
					.querySelector("[data-umami-stat-value]")
					?.textContent?.trim();
				if (statVal && /^\d+$/.test(statVal)) {
					viewsCache.set(postPath, Number(statVal));
					return;
				}

				if (statsApi?.fetchStats) {
					try {
						const data = (await statsApi.fetchStats(postPath)) as {
							pageviews?: number | { value?: number };
						} | null;
						const pv =
							typeof data?.pageviews === "number"
								? data.pageviews
								: Number(data?.pageviews?.value) || 0;
						viewsCache.set(postPath, pv);
					} catch {
						viewsCache.set(postPath, 0);
					}
				} else {
					viewsCache.set(postPath, 0);
				}
			}),
		);
	}

	const sortCards = async (mode: SortMode) => {
		activeSort = mode;
		if (mode === "views" || mode === "views-asc") {
			sortLabel.textContent = "加载中…";
			await fetchViewsForAllCards();
			if (activeSort !== mode) return;
		}

		stream.dataset.sort = mode;
		cards.sort((a, b) => {
			const pinDiff =
				Number(b.dataset.pinned || 0) - Number(a.dataset.pinned || 0);
			if (pinDiff !== 0) return pinDiff;

			if (mode === "latest") {
				const latestDiff =
					Number(b.dataset.latest || b.dataset.published || 0) -
					Number(a.dataset.latest || a.dataset.published || 0);
				if (latestDiff !== 0) return latestDiff;
				return (
					Number(b.dataset.published || 0) - Number(a.dataset.published || 0)
				);
			}
			if (mode === "oldest") {
				return (
					Number(a.dataset.published || 0) - Number(b.dataset.published || 0)
				);
			}
			const va = viewsCache.get(a.dataset.postPath || "") ?? 0;
			const vb = viewsCache.get(b.dataset.postPath || "") ?? 0;
			if (va !== vb) {
				return mode === "views" ? vb - va : va - vb;
			}
			return (
				Number(b.dataset.latest || b.dataset.published || 0) -
				Number(a.dataset.latest || a.dataset.published || 0)
			);
		});

		const frag = document.createDocumentFragment();
		frag.append(...cards);
		stream.appendChild(frag);

		visibleLimit = BATCH_SIZE;
		applyVisibility();
	};

	catBar.addEventListener("click", (e) => {
		const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(
			"[data-filter-cat]",
		);
		if (!btn) return;
		activeCategory = btn.dataset.filterCat || "";
		catBar.querySelectorAll("button").forEach((b) => {
			b.classList.toggle("tea-pill-active", b === btn);
			b.setAttribute("aria-pressed", String(b === btn));
		});
		btn.scrollIntoView({ block: "nearest", inline: "center" });
		visibleLimit = BATCH_SIZE;
		applyVisibility();
	});

	const sortChevron = document.getElementById("tea-sort-chevron");
	const options = Array.from(sortMenu.querySelectorAll("button"));
	const setSortMenuOpen = (isOpen: boolean) => {
		sortMenu.dataset.open = String(isOpen);
		sortTrigger.setAttribute("aria-expanded", String(isOpen));
		if (sortChevron) {
			sortChevron.style.transform = isOpen ? "rotate(180deg)" : "";
		}
		if (isOpen) {
			options.find((b) => b.dataset.sort === activeSort)?.focus();
		}
	};

	sortTrigger.addEventListener("click", (e) => {
		e.stopPropagation();
		const isOpen = sortMenu.dataset.open === "true";
		setSortMenuOpen(!isOpen);
	});

	sortControl.addEventListener("keydown", (event) => {
		if (event.key === "Escape" && sortMenu.dataset.open === "true") {
			setSortMenuOpen(false);
			sortTrigger.focus();
		} else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			if (sortMenu.dataset.open !== "true") {
				setSortMenuOpen(true);
				return;
			}
			const index = options.indexOf(event.target as HTMLButtonElement);
			const delta = event.key === "ArrowDown" ? 1 : -1;
			options[(index + delta + options.length) % options.length]?.focus();
		}
	});
	sortControl.addEventListener("focusout", (event) => {
		if (!sortControl.contains(event.relatedTarget as Node | null)) {
			setSortMenuOpen(false);
		}
	});

	sortMenu.addEventListener("click", async (e) => {
		const opt = (e.target as HTMLElement).closest<HTMLButtonElement>(
			"[data-sort]",
		);
		if (!opt) return;
		const mode = (opt.dataset.sort || "latest") as SortMode;
		options.forEach((b) => {
			b.classList.toggle("is-active", b === opt);
			b.setAttribute("aria-checked", String(b === opt));
		});
		setSortMenuOpen(false);
		sortTrigger.focus();

		await sortCards(mode);
		if (activeSort === mode) sortLabel.textContent = opt.textContent.trim();
	});

	const onOutsideClick = (e: MouseEvent) => {
		if (!sortControl.contains(e.target as Node)) {
			setSortMenuOpen(false);
		}
	};
	document.addEventListener("click", onOutsideClick);

	const observer = new IntersectionObserver(
		(entries) => {
			if (entries.some((e) => e.isIntersecting)) {
				const matching = getMatchingCards();
				if (visibleLimit < matching.length) {
					visibleLimit += BATCH_SIZE;
					applyVisibility();
				}
			}
		},
		{ rootMargin: "260px 0px" },
	);
	observer.observe(sentinel);

	applyVisibility();

	document.addEventListener(
		"astro:before-swap",
		() => {
			observer.disconnect();
			document.removeEventListener("click", onOutsideClick);
		},
		{ once: true },
	);
}
