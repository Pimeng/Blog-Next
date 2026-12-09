export interface PreloadOptions {
	/** Also prefetch key images inside <main> (e.g. cover/avatar) */
	includeImages?: boolean;
	/** Max number of images to prefetch when includeImages is true (default: 3) */
	maxImages?: number;
	/** Bypass Save-Data / slow-network checks */
	force?: boolean;
	/** Skip idle scheduling delay (e.g. for user hover/touch intent) */
	immediate?: boolean;
}

export interface ExternalPrewarmOptions {
	/** Bypass Save-Data / slow-network checks */
	force?: boolean;
	/** Also inject Speculation Rules cross-origin document prefetch when supported (default: true) */
	speculationPrefetch?: boolean;
}

export interface TeaPreloaderAPI {
	preload: (url: string, options?: PreloadOptions) => Promise<boolean>;
	preloadMany: (urls: string[], options?: PreloadOptions) => void;
	isPreloaded: (url: string) => boolean;
	getPreloadedPages: () => string[];
	getPreloadedAssets: () => string[];
	dnsPrefetchOrigins: (urls: string[]) => void;
	prewarmExternalUrl: (url: string, options?: ExternalPrewarmOptions) => void;
}

export interface NetworkInformationLike {
	saveData?: boolean;
	effectiveType?: string;
}
