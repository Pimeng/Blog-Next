export function initCoverImages(): void {
	const containers = document.querySelectorAll(".cover-image-container");
	containers.forEach((container) => {
		if (container.hasAttribute("data-initialized")) return;
		container.setAttribute("data-initialized", "true");

		const img = container.querySelector<HTMLImageElement>("img[data-cover-img]");
		if (!img) return;

		let apiUrls: string[] = [];
		let currentApiIndex = 1;
		const apiUrlsAttr = container.getAttribute("data-api-urls");
		if (apiUrlsAttr) {
			try {
				apiUrls = JSON.parse(apiUrlsAttr) as string[];
			} catch {
				// ignore
			}
		}

		const hideLoading = () => {
			container.setAttribute("data-loading", "false");
		};

		const showError = () => {
			container.setAttribute("data-loading", "false");
			container.setAttribute("data-error", "true");
		};

		const onError = () => {
			if (img.dataset.remote !== "true") return;

			if (currentApiIndex < apiUrls.length) {
				img.addEventListener("load", hideLoading, { once: true });
				img.addEventListener("error", onError, { once: true });
				img.src = apiUrls[currentApiIndex];
				currentApiIndex++;
			} else {
				showError();
			}
		};

		if (img.complete) {
			if (img.naturalWidth > 0) {
				hideLoading();
			} else {
				onError();
			}
		} else {
			img.addEventListener("load", hideLoading, { once: true });
			img.addEventListener("error", onError, { once: true });
		}
	});
}
