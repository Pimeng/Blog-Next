import { keepFocusInDialog } from "./dialog-focus";

interface TeaNavWindow extends Window {
	__teaIsDark?: () => boolean;
	__teaSetTheme?: (
		mode: string,
		origin?: Element | { x: number; y: number; el?: Element | null },
	) => void;
}

function setMobileDrawerOpen(open: boolean): void {
	const drawer = document.getElementById("tea-mobile-drawer");
	const mobileBtn = document.getElementById("tea-mobile-menu-btn");
	if (drawer) {
		if (!open && drawer.dataset.open === "true") {
			mobileBtn?.focus({ preventScroll: true });
		}
		drawer.inert = !open;
		drawer.dataset.open = String(open);
		drawer.setAttribute("aria-hidden", String(!open));
		if (open) document.getElementById("tea-mobile-drawer-close")?.focus();
	}
	if (mobileBtn) {
		mobileBtn.setAttribute("aria-expanded", String(open));
	}
	document.documentElement.style.overflow = open ? "hidden" : "";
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
			if (active) el.setAttribute("aria-current", "page");
			else el.removeAttribute("aria-current");
		});

	setMobileDrawerOpen(false);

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
	const backdrop = document.getElementById("tea-mobile-drawer-backdrop");
	const closeBtn = document.getElementById("tea-mobile-drawer-close");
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
			setMobileDrawerOpen(!expanded);
		});
	}

	if (drawer && !drawer.dataset.bound) {
		drawer.dataset.bound = "true";
		backdrop?.addEventListener("click", () => setMobileDrawerOpen(false));
		closeBtn?.addEventListener("click", () => setMobileDrawerOpen(false));
		drawer.addEventListener("click", (e) => {
			const target = e.target as HTMLElement | null;
			if (target?.closest("[data-mobile-drawer-close]")) {
				setMobileDrawerOpen(false);
			}
		});
		drawer.addEventListener("keydown", (e) => {
			if (e.key === "Escape") setMobileDrawerOpen(false);
			else keepFocusInDialog(drawer, e);
		});
		window.matchMedia("(min-width: 48rem)").addEventListener("change", (e) => {
			if (e.matches && drawer.dataset.open === "true")
				setMobileDrawerOpen(false);
		});
	}
}
