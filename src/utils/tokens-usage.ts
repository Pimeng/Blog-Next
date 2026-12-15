export type TokenBreakdown = {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	reasoning: number;
};

export type Usage = { tokens: number; cost: number };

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
};

const cacheKey = "tokens-usage:Pimeng:v2";
let cachedProfile: TokensProfile | null | undefined;
let profileRequest: Promise<TokensProfile | null> | undefined;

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

async function loadProfile(refresh: boolean): Promise<TokensProfile | null> {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 12000);
	try {
		const url = refresh ? `/api/tokens/?refresh=${Date.now()}` : "/api/tokens/";
		const response = await fetch(url, {
			cache: refresh ? "no-store" : "default",
			credentials: "omit",
			signal: controller.signal,
		});
		let profile: TokensProfile | null = null;
		if (response.ok) {
			const data = await response.json();
			if (isPublicProfile(data)) profile = data;
			else if (!data?.user?.isPrivate) throw new Error("Invalid Tokens API response");
		} else if (response.status !== 404 || !response.headers.get("Content-Type")?.includes("application/json")) {
			throw new Error(`Tokens API (${response.status})`);
		}

		try {
			if (profile === null) sessionStorage.removeItem(cacheKey);
			else sessionStorage.setItem(cacheKey, JSON.stringify(profile));
		} catch {
			// The in-memory cache still serves client-side navigation.
		}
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
