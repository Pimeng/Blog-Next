let pageViewsReqId = 0;

function resolveRouteLabel(pathname: string): string {
	if (pathname === "/" || /^\/\d+\/?$/.test(pathname)) return "首页";
	if (pathname.startsWith("/posts/")) return "文章页";
	if (pathname.startsWith("/about")) return "关于";
	if (pathname.startsWith("/friends")) return "友链";
	if (pathname.startsWith("/schedule_converter")) return "课表转换";
	if (pathname.startsWith("/schedule")) return "课程表";
	if (pathname.startsWith("/tokens")) return "Tokens";
	if (pathname.startsWith("/archive")) return "归档";
	if (pathname.startsWith("/sponsor")) return "赞助";
	if (pathname.startsWith("/rss")) return "RSS";
	if (pathname.startsWith("/search")) return "搜索";
	return "当前页";
}

function normalizePagePath(pathname: string): string {
	const clean = pathname.replace(/\/{2,}/g, "/");
	if (clean === "/") return "/";
	return clean.endsWith("/") ? clean : `${clean}/`;
}

function extractStatValue(raw: unknown): number {
	if (typeof raw === "number") return raw;
	if (raw && typeof raw === "object" && "value" in raw) {
		const val = Number((raw as { value?: unknown }).value);
		return Number.isFinite(val) ? val : 0;
	}
	return 0;
}

async function updateCurrentPageViews(): Promise<void> {
	const card = document.getElementById("tea-page-views-card");
	const pvEl = document.getElementById("tea-current-pageviews");
	const uvEl = document.getElementById("tea-current-visitors");
	const routeEl = document.getElementById("tea-page-views-route");
	if (!card || !pvEl || !uvEl) return;

	const reqId = ++pageViewsReqId;
	const normalizedPath = normalizePagePath(window.location.pathname);

	if (routeEl) {
		routeEl.textContent = resolveRouteLabel(normalizedPath);
	}

	const statsApi = window.FireflyUmamiStats;
	if (!statsApi?.fetchStats) {
		pvEl.textContent = "—";
		uvEl.textContent = "—";
		return;
	}

	pvEl.style.opacity = "0.45";
	uvEl.style.opacity = "0.45";

	try {
		const stats = (await statsApi.fetchStats(normalizedPath)) as {
			pageviews?: unknown;
			visitors?: unknown;
		} | null;
		if (reqId !== pageViewsReqId) return;

		pvEl.textContent = String(
			Math.max(0, Math.round(extractStatValue(stats?.pageviews))),
		);
		uvEl.textContent = String(
			Math.max(0, Math.round(extractStatValue(stats?.visitors))),
		);
	} catch {
		if (reqId !== pageViewsReqId) return;
		pvEl.textContent = "—";
		uvEl.textContent = "—";
	} finally {
		if (reqId === pageViewsReqId) {
			pvEl.style.opacity = "1";
			uvEl.style.opacity = "1";
		}
	}
}

export function updateLeftSidebarStats(): void {
	document
		.querySelectorAll<HTMLElement>("[data-tea-last-update]")
		.forEach((el) => {
			const iso = el.dataset.lastPost;
			if (!iso) return;
			const diffDays = Math.floor(
				(Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24),
			);
			el.textContent = diffDays <= 0 ? "今天" : `${diffDays} 天前`;
		});
	void updateCurrentPageViews();
}
