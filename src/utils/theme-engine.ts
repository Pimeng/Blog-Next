export type ThemeOrigin =
	| Element
	| { x: number; y: number; el?: Element | null };

interface TeaThemeWindow extends Window {
	__teaThemeListenersBound?: boolean;
	__teaThemeCfg?: {
		defaultMode?: string;
		darkTheme?: string;
		lightTheme?: string;
	};
	__teaApplyTheme?: (doc?: Document) => void;
	__teaIsDark?: () => boolean;
	__teaGetThemeMode?: () => string;
	__teaSetTheme?: (mode: string, originElOrPoint?: ThemeOrigin) => void;
}

export function initThemeEngine(): void {
	const win = window as TeaThemeWindow;
	if (win.__teaThemeListenersBound) return;
	win.__teaThemeListenersBound = true;

	const applyTheme = (doc?: Document) => win.__teaApplyTheme?.(doc || document);
	const getDefaultMode = () => win.__teaThemeCfg?.defaultMode || "system";

	document.addEventListener("astro:before-swap", (event: Event) => {
		const swapEvent = event as Event & { newDocument?: Document };
		if (swapEvent.newDocument) {
			applyTheme(swapEvent.newDocument);
		}
	});

	document.addEventListener("astro:after-swap", () => {
		applyTheme(document);
	});

	window
		.matchMedia("(prefers-color-scheme: dark)")
		.addEventListener("change", () => {
			const stored = localStorage.getItem("theme") || getDefaultMode();
			if (stored === "system") {
				applyTheme(document);
				window.dispatchEvent(new CustomEvent("tea:theme-change"));
			}
		});

	win.__teaIsDark = () => document.documentElement.classList.contains("dark");

	win.__teaGetThemeMode = () =>
		localStorage.getItem("theme") || getDefaultMode();

	win.__teaSetTheme = (mode: string, originElOrPoint?: ThemeOrigin) => {
		const root = document.documentElement;
		const wasDark = root.classList.contains("dark");
		const willBeDark =
			mode === "dark" ||
			(mode === "system" &&
				window.matchMedia("(prefers-color-scheme: dark)").matches);

		const commit = () => {
			localStorage.setItem("theme", mode);
			applyTheme(document);
			window.dispatchEvent(
				new CustomEvent("tea:theme-change", { detail: { mode } }),
			);
		};

		const prefersReduced =
			document.documentElement.dataset.teaMotion === "reduced" ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;

		if (
			wasDark === willBeDark ||
			prefersReduced ||
			typeof document.startViewTransition !== "function"
		) {
			commit();
			return;
		}

		let x = window.innerWidth - 48;
		let y = 30;
		let triggerBtn: HTMLElement | null = null;
		if (originElOrPoint instanceof Element) {
			triggerBtn = originElOrPoint as HTMLElement;
			const rect = originElOrPoint.getBoundingClientRect();
			x = rect.left + rect.width / 2;
			y = rect.top + rect.height / 2;
		} else if (
			originElOrPoint &&
			typeof originElOrPoint.x === "number" &&
			typeof originElOrPoint.y === "number"
		) {
			x = originElOrPoint.x;
			y = originElOrPoint.y;
			if (originElOrPoint.el instanceof Element) {
				triggerBtn = originElOrPoint.el as HTMLElement;
			}
		}

		const maxDist = Math.hypot(
			Math.max(x, window.innerWidth - x),
			Math.max(y, window.innerHeight - y),
		);
		const endR = Math.ceil(maxDist + 16);
		const cx = Math.round(x);
		const cy = Math.round(y);

		root.setAttribute(
			"data-tea-theme-transition",
			willBeDark ? "to-dark" : "to-light",
		);

		if (triggerBtn) {
			triggerBtn.style.viewTransitionName = "tea-theme-toggle-button";
		}

		const transition = document.startViewTransition(() => {
			commit();
		});

		transition.ready
			.then(() => {
				document.documentElement.animate(
					{
						clipPath: [
							`circle(0px at ${cx}px ${cy}px)`,
							`circle(${endR}px at ${cx}px ${cy}px)`,
						],
					},
					{
						duration: 580,
						easing: "cubic-bezier(0.35, 0, 0.2, 1)",
						fill: "both",
						pseudoElement: "::view-transition-new(root)",
					},
				);
			})
			.catch(() => {
				// ignore if view transition was skipped
			});

		transition.finished.finally(() => {
			root.removeAttribute("data-tea-theme-transition");
			if (triggerBtn) {
				triggerBtn.style.viewTransitionName = "";
			}
			window.dispatchEvent(new CustomEvent("tea:theme-transition-end"));
		});
	};
}
