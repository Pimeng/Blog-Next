export function enhanceMarkdownContainers(): void {
	document
		.querySelectorAll<HTMLElement>(
			".custom-md table:not([data-scroll-wrapped])",
		)
		.forEach((table) => {
			if (
				table.parentElement?.classList.contains("horizontal-scroll-container")
			) {
				table.dataset.scrollWrapped = "true";
				return;
			}
			const wrapper = document.createElement("div");
			wrapper.className = "horizontal-scroll-container";
			table.parentNode?.insertBefore(wrapper, table);
			wrapper.appendChild(table);
			table.dataset.scrollWrapped = "true";
		});

	document
		.querySelectorAll<HTMLElement>(".katex-display:not([data-scroll-wrapped])")
		.forEach((el) => {
			if (el.parentElement?.classList.contains("katex-display-container")) {
				el.dataset.scrollWrapped = "true";
				return;
			}
			const wrapper = document.createElement("div");
			wrapper.className = "katex-display-container";
			el.parentNode?.insertBefore(wrapper, el);
			wrapper.appendChild(el);
			el.dataset.scrollWrapped = "true";
		});
}
