import { generatePageNumbers } from "@/utils/pagination";

function hydrateItemImage(item: Element): void {
	const image = item.querySelector("img[data-src]");
	if (image) {
		const deferredSrc = image.getAttribute("data-src");
		if (deferredSrc) {
			image.setAttribute("src", deferredSrc);
			image.removeAttribute("data-src");
		}
	}
}

export function initClientPaginations(): void {
	const paginations = document.querySelectorAll<HTMLElement>(
		"[data-pagination-section]",
	);

	paginations.forEach((pagination) => {
		if (pagination.dataset.bound === "true") return;
		pagination.dataset.bound = "true";

		const sectionId = pagination.dataset.paginationSection || "";
		const itemsPerPage = Number(pagination.dataset.itemsPerPage || 12);
		if (!sectionId) return;

		let currentPage = 1;

		const updateMobileDisplay = () => {
			const mobileCurrentPage = pagination.querySelector(".mobile-current-page");
			if (mobileCurrentPage) {
				mobileCurrentPage.textContent = currentPage.toString();
			}
		};

		const updatePaginationButtons = (totalPages: number) => {
			const prevButtons =
				pagination.querySelectorAll<HTMLButtonElement>('[data-page="prev"]');
			const nextButtons =
				pagination.querySelectorAll<HTMLButtonElement>('[data-page="next"]');
			const pageNumbersContainer = pagination.querySelector<HTMLElement>(
				`[data-page-numbers="${sectionId}"]`,
			);

			prevButtons.forEach((btn) => {
				btn.disabled = currentPage === 1;
			});
			nextButtons.forEach((btn) => {
				btn.disabled = currentPage === totalPages;
			});

			if (pageNumbersContainer) {
				pageNumbersContainer.innerHTML = "";
				const pageNumbers = generatePageNumbers(currentPage, totalPages);

				pageNumbers.forEach((pageItem) => {
					if (pageItem === "...") {
						const iconContainer = document.createElement("span");
						iconContainer.innerHTML =
							'<svg class="mx-1" width="24" height="24" viewBox="0 0 24 24"><path fill="currentColor" d="M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>';
						if (iconContainer.firstChild) {
							pageNumbersContainer.appendChild(iconContainer.firstChild);
						}
					} else {
						const button = document.createElement("button");
						button.type = "button";
						button.className =
							pageItem === currentPage
								? "rounded-lg overflow-hidden w-11 h-11 flex items-center justify-center font-bold bg-(--primary) text-white dark:text-black/70"
								: "rounded-lg overflow-hidden w-11 h-11 flex items-center justify-center font-bold btn-card active:scale-[0.85]";
						button.dataset.page = pageItem.toString();
						button.dataset.section = sectionId;
						button.textContent = pageItem.toString();
						button.addEventListener("click", () => {
							currentPage = pageItem;
							updatePage();
							updateMobileDisplay();
						});
						pageNumbersContainer.appendChild(button);
					}
				});
			}
		};

		const updatePage = () => {
			const items = document.querySelectorAll<HTMLElement>(
				`[data-item-section="${sectionId}"]:not(.hidden)`,
			);
			const totalPages = Math.ceil(items.length / itemsPerPage);
			const sectionElement = document.querySelector<HTMLElement>(
				`[data-section="${sectionId}"]`,
			);
			const shouldHydrateImages = !sectionElement?.classList.contains("hidden");

			for (const item of items) {
				item.style.display = "none";
			}

			const startIndex = (currentPage - 1) * itemsPerPage;
			const endIndex = startIndex + itemsPerPage;
			for (let i = startIndex; i < endIndex && i < items.length; i++) {
				items[i].style.display = "block";
				if (shouldHydrateImages) {
					hydrateItemImage(items[i]);
				}
			}

			updatePaginationButtons(totalPages);
		};

		pagination
			.querySelectorAll<HTMLButtonElement>("[data-page]")
			.forEach((button) => {
				button.addEventListener("click", () => {
					const page = button.dataset.page;
					if (page === "prev") {
						currentPage = Math.max(1, currentPage - 1);
					} else if (page === "next") {
						const items = document.querySelectorAll(
							`[data-item-section="${sectionId}"]:not(.hidden)`,
						);
						const totalPages = Math.ceil(items.length / itemsPerPage);
						currentPage = Math.min(totalPages, currentPage + 1);
					} else if (page) {
						currentPage = Number.parseInt(page, 10);
					}

					updatePage();
					updateMobileDisplay();
				});
			});

		pagination.addEventListener("updatePagination", () => {
			currentPage = 1;
			updatePage();
			updateMobileDisplay();
		});

		updatePage();
	});
}
