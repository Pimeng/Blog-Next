export type TokenBreakdown = {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	reasoning: number;
};

export type Usage = { tokens: number; cost: number };

export type ModelCatalogEntry = {
	canonicalId: string;
	litellmKey: string;
	provider?: string;
	inputCostPerToken?: number;
	outputCostPerToken?: number;
	cacheReadCostPerToken?: number;
	cacheWriteCostPerToken?: number;
	maxInputTokens?: number;
	maxOutputTokens?: number;
	source?: string;
};

export type Contribution = {
	date: string;
	totals: Usage;
	tokenBreakdown: TokenBreakdown;
	clients: {
		client: string;
		models: Record<string, Usage>;
	}[];
};

export type TokensProfile = {
	user: { isPrivate: boolean };
	stats: {
		totalTokens: number;
		totalCost: number;
		inputTokens: number;
		outputTokens: number;
		cacheReadTokens: number;
		cacheWriteTokens: number;
		reasoningTokens: number;
		activeDays: number;
		sessionCount?: number;
		submissionCount?: number;
	};
	dateRange: { start: string | null; end: string | null };
	updatedAt: string | null;
	clients?: string[];
	contributions: Contribution[];
	modelUsage: (Usage & { model: string })[];
	modelCatalog?: Record<string, ModelCatalogEntry>;
};

const publicApiBase = "https://tokens.ci/api/v1/users/Pimeng";
const cacheKey = "tokens-usage:Pimeng:v4";
let cachedProfile: TokensProfile | null | undefined;
let profileRequest: Promise<TokensProfile | null> | undefined;
let catalogRequest: Promise<Record<string, ModelCatalogEntry> | undefined> | undefined;

function isJsonResponse(response: Response): boolean {
	return response.headers.get("Content-Type")?.includes("application/json") ?? false;
}

function isPublicProfile(data: Partial<TokensProfile> | null): data is TokensProfile {
	return Boolean(data?.user && !data.user.isPrivate && data.stats && data.dateRange &&
		Array.isArray(data.contributions) && Array.isArray(data.modelUsage));
}

function readCachedProfile(): TokensProfile | undefined {
	try {
		const cached = sessionStorage.getItem(cacheKey);
		if (cached) {
			const data = JSON.parse(cached);
			if (isPublicProfile(data)) return data;
		}
	} catch {
		// Storage can be unavailable, or the cached data may be unreadable.
	}
}

function writeCachedProfile(profile: TokensProfile | null) {
	try {
		if (profile === null) sessionStorage.removeItem(cacheKey);
		else sessionStorage.setItem(cacheKey, JSON.stringify(profile));
	} catch {
		// The in-memory cache still serves client-side navigation.
	}
}

async function fetchPublicJson(url: string, signal: AbortSignal): Promise<unknown | null> {
	const response = await fetch(url, {
		headers: { Accept: "application/json" },
		credentials: "omit",
		signal,
	});
	if (response.ok && isJsonResponse(response)) return response.json();
	if (response.status === 404 && isJsonResponse(response)) return null;
	throw new Error(`Tokens v1 API (${response.status})`);
}

async function loadFromOfficialV1(signal: AbortSignal): Promise<TokensProfile | null> {
	const [summary, daily, models] = await Promise.all([
		fetchPublicJson(publicApiBase, signal),
		fetchPublicJson(`${publicApiBase}/daily`, signal),
		fetchPublicJson(`${publicApiBase}/models`, signal),
	]) as [
		{ stats?: TokensProfile["stats"]; dateRange?: TokensProfile["dateRange"]; updatedAt?: string | null } | null,
		{ daily?: { date: string; tokens: number; cost: number; tokenBreakdown: TokenBreakdown }[] } | null,
		{ models?: TokensProfile["modelUsage"] } | null,
	];

	if (summary === null || daily === null || models === null) return null;
	if (!summary?.stats || !summary.dateRange || !Array.isArray(daily?.daily) ||
		!Array.isArray(models?.models)) {
		throw new Error("Invalid Tokens v1 API response");
	}

	return {
		user: { isPrivate: false },
		stats: summary.stats,
		dateRange: summary.dateRange,
		updatedAt: summary.updatedAt ?? null,
		contributions: daily.daily.map(({ date, tokens, cost, tokenBreakdown }) => ({
			date,
			totals: { tokens, cost },
			tokenBreakdown,
			clients: [],
		})),
		modelUsage: models.models,
	};
}

async function loadFromLegacyFallback(refresh: boolean, signal: AbortSignal): Promise<TokensProfile | null> {
	const url = refresh ? `/api/tokens/?refresh=${Date.now()}` : "/api/tokens/";
	const response = await fetch(url, {
		cache: refresh ? "no-store" : "default",
		credentials: "omit",
		signal,
	});
	if (response.ok && isJsonResponse(response)) {
		const data = await response.json();
		if (isPublicProfile(data)) return data;
		if (data?.user?.isPrivate) return null;
		throw new Error("Invalid Tokens fallback API response");
	}
	if (response.status === 404 && isJsonResponse(response)) return null;
	throw new Error(`Tokens fallback API (${response.status})`);
}

async function loadProfile(refresh: boolean): Promise<TokensProfile | null> {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 12000);
	try {
		let profile: TokensProfile | null;
		try {
			profile = await loadFromOfficialV1(controller.signal);
		} catch {
			// Fall back to the legacy tokens.ci/api/users proxy when official v1 is unavailable.
			profile = await loadFromLegacyFallback(refresh, controller.signal);
		}

		writeCachedProfile(profile);
		cachedProfile = profile;
		return profile;
	} finally {
		clearTimeout(timeout);
	}
}

export function getTokensProfile(refresh = false): Promise<TokensProfile | null> {
	if (profileRequest) return profileRequest;
	if (!refresh) {
		if (cachedProfile === undefined) cachedProfile = readCachedProfile();
		if (cachedProfile !== undefined) return Promise.resolve(cachedProfile);
	}

	profileRequest = loadProfile(refresh).finally(() => {
		profileRequest = undefined;
	});
	return profileRequest;
}

export function loadTokensModelCatalog(
	profile: TokensProfile,
): Promise<Record<string, ModelCatalogEntry> | undefined> {
	if (profile.modelCatalog && Object.keys(profile.modelCatalog).length > 0) {
		return Promise.resolve(profile.modelCatalog);
	}
	if (catalogRequest) return catalogRequest;

	const uniqueModels = [...new Set(profile.modelUsage.map(({ model }) => model).filter(Boolean))];
	const params = new URLSearchParams({ pricing: "1" });
	if (uniqueModels.length > 0) {
		const joined = uniqueModels.join(",");
		if (encodeURIComponent(joined).length <= 1800) {
			params.set("models", joined);
		}
	}

	catalogRequest = (async () => {
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 6000);
		try {
			const response = await fetch(`/api/tokens/?${params.toString()}`, {
				credentials: "omit",
				signal: controller.signal,
			});
			if (!response.ok || !isJsonResponse(response)) return undefined;
			const data = await response.json();
			const catalog = data?.modelCatalog;
			if (!catalog || typeof catalog !== "object" || Object.keys(catalog).length === 0) {
				return undefined;
			}
			if (cachedProfile === profile) {
				cachedProfile = { ...profile, modelCatalog: catalog };
				writeCachedProfile(cachedProfile);
			}
			return catalog as Record<string, ModelCatalogEntry>;
		} catch {
			// LiteLLM pricing enrichment is optional; fail silently on static hosts or timeouts.
			return undefined;
		} finally {
			clearTimeout(timeout);
		}
	})().finally(() => {
		catalogRequest = undefined;
	});

	return catalogRequest;
}
