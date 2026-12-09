const PERSIST_ATTR = "data-tea-persist-style";
const inFlight = new Map<string, Promise<void>>();

interface TeaStylesheetWindow extends Window {
	__teaPersistStyleBound?: boolean;
}

function bindPersistListener(): void {
	const win = window as TeaStylesheetWindow;
	if (win.__teaPersistStyleBound) return;
	win.__teaPersistStyleBound = true;

	document.addEventListener("astro:before-swap", (event: Event) => {
		const swapEvent = event as Event & { newDocument?: Document };
		const newHead = swapEvent.newDocument?.head;
		if (!newHead) return;

		for (const link of document.head.querySelectorAll<HTMLLinkElement>(
			`link[rel="stylesheet"][${PERSIST_ATTR}]`,
		)) {
			const href = link.getAttribute("href");
			if (
				href &&
				!newHead.querySelector(
					`link[rel="stylesheet"][href="${CSS.escape(href)}"]`,
				)
			) {
				newHead.appendChild(link.cloneNode(true));
			}
		}
	});
}

/**
 * Dynamically inject a stylesheet into document.head and preserve it across
 * Astro ClientRouter (View Transitions) head swaps so lazy-loaded CSS is never
 * stripped on subsequent SPA navigations.
 */
export function ensurePersistentStylesheet(href: string): Promise<void> {
	bindPersistListener();

	const selector = `link[rel="stylesheet"][href="${CSS.escape(href)}"]`;
	const existing = document.head.querySelector<HTMLLinkElement>(selector);
	if (existing) {
		existing.setAttribute(PERSIST_ATTR, "");
		return inFlight.get(href) ?? Promise.resolve();
	}

	const pending = new Promise<void>((resolve) => {
		const link = document.createElement("link");
		link.rel = "stylesheet";
		link.href = href;
		link.setAttribute(PERSIST_ATTR, "");
		const done = () => {
			inFlight.delete(href);
			resolve();
		};
		link.onload = done;
		link.onerror = done;
		document.head.appendChild(link);
	});

	inFlight.set(href, pending);
	return pending;
}
