interface TeaNavWindow extends Window {
	__teaIsDark?: () => boolean;
	__teaSetTheme?: (
		mode: string,
		origin?: Element | { x: number; y: number; el?: Element | null },
	) => void;
}

export function syncNavbarState(): void {
	const path = window.location.pathname;
	document
		.querySelectorAll<HTMLAnchorElement>("[data-nav-link]")
		.forEach((el) => {
			const href = el.dataset.navLink || "";
			const active =
				href === "/"
					? path === "/" || /^\/\d+\/?$/.test(path)
					: path.startsWith(href);
			el.classList.toggle("is-active", active);
		});

	const drawer = document.getElementById("tea-mobile-drawer");
	const mobileBtn = document.getElementById("tea-mobile-menu-btn");
	if (drawer && mobileBtn) {
		drawer.dataset.open = "false";
		mobileBtn.setAttribute("aria-expanded", "false");
	}

	const toggleBtn = document.getElementById("tea-theme-toggle");
	if (toggleBtn) {
		const isDark = document.documentElement.classList.contains("dark");
		toggleBtn.title = isDark ? "切换到亮色模式" : "切换到暗色模式";
		toggleBtn.setAttribute("aria-pressed", String(isDark));
	}
}

export function bindNavbarOnce(): void {
	const toggleBtn = document.getElementById("tea-theme-toggle");
	const mobileBtn = document.getElementById("tea-mobile-menu-btn");
	const drawer = document.getElementById("tea-mobile-drawer");
	const win = window as TeaNavWindow;

	if (toggleBtn && !toggleBtn.dataset.bound) {
		toggleBtn.dataset.bound = "true";
		toggleBtn.addEventListener("click", (e) => {
			const isDark =
				win.__teaIsDark?.() ??
				document.documentElement.classList.contains("dark");
			const next = isDark ? "light" : "dark";
			const hasPointer = e.clientX !== 0 || e.clientY !== 0;
			const origin = hasPointer
				? { x: e.clientX, y: e.clientY, el: toggleBtn }
				: toggleBtn;
			win.__teaSetTheme?.(next, origin);
			syncNavbarState();
		});
	}

	if (mobileBtn && drawer && !mobileBtn.dataset.bound) {
		mobileBtn.dataset.bound = "true";
		mobileBtn.addEventListener("click", () => {
			const expanded = mobileBtn.getAttribute("aria-expanded") === "true";
			mobileBtn.setAttribute("aria-expanded", String(!expanded));
			drawer.dataset.open = String(!expanded);
		});
	}
}
