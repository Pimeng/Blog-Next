export interface SearchResultItem {
	url: string;
	title: string;
	excerpt: string;
	date?: string;
	category?: string;
}

export interface MetaPost {
	id: string;
	title: string;
	description?: string;
	published: number;
	category?: string;
}

export type SearchMode = "pagefind" | "meta";

let pagefindTried = false;
let cachedMetaPosts: MetaPost[] | null = null;

export function formatSearchDate(ts: number): string {
	const d = new Date(ts);
	return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

export async function ensurePagefind(): Promise<void> {
	if (pagefindTried) return;
	pagefindTried = true;
	if (typeof window === "undefined" || window.pagefind) return;
	try {
		const scriptUrl = "/pagefind/pagefind.js";
		const res = await fetch(scriptUrl, { method: "HEAD" });
		if (!res.ok) return;
		const pf = (await import(/* @vite-ignore */ scriptUrl)) as {
			options?: (opts: { excerptLength: number }) => Promise<void>;
			search: Window["pagefind"]["search"];
		};
		if (typeof pf.options === "function") {
			await pf.options({ excerptLength: 22 });
		}
		window.pagefind = pf as Window["pagefind"];
	} catch {
		// Fallback to meta index in dev mode
	}
}

export async function fetchPostMeta(): Promise<MetaPost[]> {
	if (cachedMetaPosts && cachedMetaPosts.length > 0) {
		return cachedMetaPosts;
	}
	try {
		const res = await fetch("/api/allPostMeta.json");
		if (res.ok) {
			const data = (await res.json()) as MetaPost[];
			cachedMetaPosts = data;
			return data;
		}
	} catch {
		// ignore
	}
	return cachedMetaPosts ?? [];
}

export function toRecentSearchItems(
	posts: MetaPost[],
	limit = 6,
): SearchResultItem[] {
	return posts.slice(0, limit).map((p) => ({
		url: `/posts/${p.id.replace(/\.(md|mdx)$/i, "")}/`,
		title: p.title,
		excerpt: p.description || "",
		date: formatSearchDate(p.published),
		category: p.category,
	}));
}

export async function searchPosts(
	rawQuery: string,
	limit = 12,
): Promise<{ mode: SearchMode; results: SearchResultItem[] }> {
	const q = rawQuery.trim();
	if (!q) {
		return { mode: "meta", results: [] };
	}

	await ensurePagefind();
	const pf = typeof window !== "undefined" ? window.pagefind : undefined;
	if (pf && typeof pf.search === "function") {
		const response = await pf.search(q);
		const items = await Promise.all(
			response.results.slice(0, limit).map((r) => r.data()),
		);
		return {
			mode: "pagefind",
			results: items.map((item) => ({
				url: item.url,
				title: item.meta?.title || item.url,
				excerpt: item.excerpt || "",
			})),
		};
	}

	const posts = await fetchPostMeta();
	const lower = q.toLowerCase();
	const filtered = posts
		.filter((p) =>
			`${p.title} ${p.description || ""} ${p.category || ""}`
				.toLowerCase()
				.includes(lower),
		)
		.slice(0, limit)
		.map((p) => ({
			url: `/posts/${p.id.replace(/\.(md|mdx)$/i, "")}/`,
			title: p.title,
			excerpt: p.description || "",
			date: formatSearchDate(p.published),
			category: p.category,
		}));

	return { mode: "meta", results: filtered };
}
