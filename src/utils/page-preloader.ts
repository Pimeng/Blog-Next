export { dnsPrefetchOrigins, prewarmExternalUrl } from "./preloader/external";
export {
	isPagePreloaded,
	preloadPage,
	preloadPages,
} from "./preloader/internal";
export { initHotPagePreloader } from "./preloader/triggers";
export type {
	ExternalPrewarmOptions,
	PreloadOptions,
	TeaPreloaderAPI,
} from "./preloader/types";
