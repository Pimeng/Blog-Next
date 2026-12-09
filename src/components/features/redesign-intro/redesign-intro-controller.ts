const STORAGE_KEY = "tea_redesign_v2_seen";

interface RedesignWindow extends Window {
	__teaRedesignSeen?: boolean;
}

function nudgeEnterButton(enterBtn: HTMLElement | null): void {
	if (!enterBtn) return;
	enterBtn.classList.remove("is-nudged");
	requestAnimationFrame(() => {
		enterBtn.classList.add("is-nudged");
	});
}

export function initRedesignIntro(): void {
	const rootEl = document.documentElement;
	const overlay = document.getElementById("tea-legacy-intro");
	if (!overlay) return;

	if (rootEl.getAttribute("data-tea-legacy-intro") !== "active") {
		overlay.remove();
		return;
	}

	if (overlay.dataset.initialized === "true") return;
	overlay.dataset.initialized = "true";

	const wallpaperEl = document.getElementById("tea-legacy-wallpaper");
	if (wallpaperEl) {
		const isMobile = window.matchMedia("(max-width: 767px)").matches;
		const bgUrl = isMobile
			? overlay.dataset.bgMobile
			: overlay.dataset.bgDesktop;
		if (bgUrl) {
			wallpaperEl.style.backgroundImage = `url("${bgUrl}")`;
		}
	}

	const stage = document.getElementById("tea-legacy-stage");
	const backdrop = document.getElementById("tea-legacy-modal-backdrop");
	const enterBtn = document.getElementById("tea-legacy-enter-btn");
	const flood = document.getElementById("tea-legacy-flood");
	const floodBrand = document.getElementById("tea-legacy-flood-brand");

	const prefersReduced = window.matchMedia(
		"(prefers-reduced-motion: reduce)",
	).matches;
	const isPreview = new URLSearchParams(window.location.search).has(
		"preview-redesign",
	);

	window.setTimeout(
		() => {
			overlay.setAttribute("data-modal-open", "true");
			if (enterBtn) {
				enterBtn.focus({ preventScroll: true });
			}
		},
		prefersReduced ? 80 : 480,
	);

	if (backdrop && enterBtn) {
		backdrop.addEventListener("click", (e) => {
			if (e.target === backdrop) {
				nudgeEnterButton(enterBtn);
			}
		});
	}

	const onKeyDown = (e: KeyboardEvent) => {
		if (e.key === "Escape") {
			e.preventDefault();
			e.stopPropagation();
			nudgeEnterButton(enterBtn);
		}
	};
	window.addEventListener("keydown", onKeyDown, true);

	let transitioning = false;
	if (enterBtn && flood) {
		enterBtn.addEventListener("click", () => {
			if (transitioning) return;
			transitioning = true;

			if (!isPreview) {
				(window as RedesignWindow).__teaRedesignSeen = true;
				try {
					localStorage.setItem(STORAGE_KEY, "1");
				} catch {
					// Ignore storage quota / privacy mode errors
				}
			}

			const rect = enterBtn.getBoundingClientRect();
			const cx = Math.round(rect.left + rect.width / 2);
			const cy = Math.round(rect.top + rect.height / 2);
			const startR = Math.max(24, Math.round(rect.height / 2));
			const maxR = Math.ceil(
				Math.hypot(
					Math.max(cx, window.innerWidth - cx),
					Math.max(cy, window.innerHeight - cy),
				) + 48,
			);

			const btnColor =
				window.getComputedStyle(enterBtn).backgroundColor || "#ee7c37";
			flood.style.backgroundColor = btnColor;
			flood.style.clipPath = `circle(${startR}px at ${cx}px ${cy}px)`;
			flood.style.opacity = "1";

			overlay.setAttribute("data-flooding", "true");

			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					flood.classList.add("is-expanding");
					flood.style.clipPath = `circle(${maxR}px at ${cx}px ${cy}px)`;
				});
			});

			const expandMs = prefersReduced ? 180 : 620;
			const holdMs = prefersReduced ? 180 : 560;
			const revealMs = prefersReduced ? 220 : 780;

			const feather = Math.round(
				Math.min(
					160,
					Math.max(
						84,
						Math.hypot(window.innerWidth, window.innerHeight) * 0.08,
					),
				),
			);
			const holeEnd = Math.ceil(
				Math.hypot(window.innerWidth / 2, window.innerHeight / 2) +
					feather +
					32,
			);
			flood.style.setProperty("--tea-flood-feather", `${feather}px`);
			flood.style.setProperty("--tea-flood-hole-end", `${holeEnd}px`);

			window.setTimeout(() => {
				if (stage) stage.classList.add("is-hidden");
				if (backdrop) backdrop.classList.add("is-hidden");
				rootEl.setAttribute("data-tea-legacy-intro", "covered");
				if (floodBrand) floodBrand.classList.add("is-visible");
			}, expandMs);

			window.setTimeout(() => {
				if (floodBrand) {
					floodBrand.classList.remove("is-visible");
					floodBrand.classList.add("is-leaving");
				}
				rootEl.setAttribute("data-tea-legacy-intro", "revealing");
				flood.classList.add("is-revealing");
			}, expandMs + holdMs);

			window.setTimeout(() => {
				window.removeEventListener("keydown", onKeyDown, true);
				rootEl.removeAttribute("data-tea-legacy-intro");
				overlay.remove();
			}, expandMs + holdMs + revealMs + 40);
		});
	}
}

let boundPageLoad = false;

export function bindRedesignIntro(): void {
	initRedesignIntro();
	if (!boundPageLoad) {
		boundPageLoad = true;
		document.addEventListener("astro:page-load", initRedesignIntro);
	}
}
