const publicProfileUrl = "https://tokens.ci/api/v1/users/Pimeng";
const legacyProfileUrl = "https://tokens.ci/api/users/Pimeng";
const litellmPricingUrls = [
	"https://cdn.jsdelivr.net/gh/BerriAI/litellm@main/model_prices_and_context_window.json",
	"https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json",
];
const litellmCacheTtlMs = 6 * 60 * 60 * 1000;
const litellmFetchTimeoutMs = 4500;

// Private / third-party relay aliases that do not exist in LiteLLM's catalog.
const privateModelAliases = new Map([
	["k3.1-pro", "kimi-k3.1-pro"],
	["kimi-k3.1-pro-ta", "kimi-k3.1-pro"],
	["gemini-3.8-flash-n", "gemini-3.8-flash"],
	["gemini-4-argon-trial", "gemini-4-argon"],
]);

const preferredProviders = new Map([
	["openai", 100],
	["anthropic", 100],
	["gemini", 100],
	["deepseek", 100],
	["moonshot", 100],
	["zai", 100],
	["zhipu", 95],
	["xai", 95],
	["mistral", 95],
	["minimax", 95],
	["dashscope", 85],
	["qwen", 85],
	["vertex_ai", 75],
	["bedrock", 70],
	["azure", 65],
	["azure_ai", 65],
	["openrouter", 50],
	["github_copilot", 40],
]);

const chatModes = new Set(["chat", "responses", "completion", undefined]);
const genericBaseNameRe = /^(?:max|mini|pro|fast|chat|auto|base|lite|nano|flash|latest|v\d+)$/;
const effortSuffixRe =
	/-(?:tiered-(?:minimal|low|medium|high|xhigh|max|ultra)|minimal|low|medium|high|xhigh|max|ultra|thinking)$/;
const dateSuffixRe = /-(?:20\d{6}|\d{4})$/;

let litellmIndexCache = null;
let litellmIndexExpiresAt = 0;
let litellmIndexPromise = null;

function fetchUsage(url, signal) {
	return fetch(url, { headers: { Accept: "application/json" }, signal });
}

function isJson(response) {
	return response.headers.get("Content-Type")?.includes("application/json") ?? false;
}

async function readUsage(response) {
	if (response.ok && isJson(response)) return response.json();
	await response.body?.cancel();
	if (response.status === 404) return null;
	throw new Error(`Unexpected Tokens API response (${response.status})`);
}

function toFiniteNumber(value) {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function toSafeHttpUrl(value) {
	if (typeof value !== "string") return undefined;
	try {
		const url = new URL(value);
		if (url.protocol === "https:" || url.protocol === "http:") return url.href;
	} catch {
		// Ignore malformed source URLs from upstream data.
	}
	return undefined;
}

function scoreLiteLLMEntry(key, entry) {
	let score = preferredProviders.get(entry.litellm_provider) ?? 20;
	if (!key.includes("/")) score += 15;
	if (entry.mode === "chat") score += 10;
	if (typeof entry.input_cost_per_token === "number") score += 8;
	if (typeof entry.output_cost_per_token === "number") score += 8;
	if (typeof entry.max_input_tokens === "number") score += 4;
	if (entry.source) score += 2;
	return score;
}

function compactLiteLLMEntry(key, entry) {
	const canonicalId = key.slice(key.lastIndexOf("/") + 1).toLowerCase();
	const compact = {
		canonicalId,
		litellmKey: key,
	};
	if (typeof entry.litellm_provider === "string" && entry.litellm_provider) {
		compact.provider = entry.litellm_provider;
	}
	const inputCostPerToken = toFiniteNumber(entry.input_cost_per_token);
	if (inputCostPerToken !== undefined) compact.inputCostPerToken = inputCostPerToken;
	const outputCostPerToken = toFiniteNumber(entry.output_cost_per_token);
	if (outputCostPerToken !== undefined) compact.outputCostPerToken = outputCostPerToken;
	const cacheReadCostPerToken = toFiniteNumber(entry.cache_read_input_token_cost);
	if (cacheReadCostPerToken !== undefined) compact.cacheReadCostPerToken = cacheReadCostPerToken;
	const cacheWriteCostPerToken = toFiniteNumber(entry.cache_creation_input_token_cost);
	if (cacheWriteCostPerToken !== undefined) compact.cacheWriteCostPerToken = cacheWriteCostPerToken;
	const maxInputTokens = toFiniteNumber(entry.max_input_tokens);
	if (maxInputTokens !== undefined) compact.maxInputTokens = maxInputTokens;
	const maxOutputTokens = toFiniteNumber(entry.max_output_tokens);
	if (maxOutputTokens !== undefined) compact.maxOutputTokens = maxOutputTokens;
	const source = toSafeHttpUrl(entry.source);
	if (source) compact.source = source;
	return compact;
}

function buildLiteLLMIndex(rawCatalog) {
	const byExact = new Map();
	const byBase = new Map();

	for (const [key, entry] of Object.entries(rawCatalog)) {
		if (key === "sample_spec" || !entry || typeof entry !== "object") continue;
		if (!chatModes.has(entry.mode)) continue;

		const lowerKey = key.toLowerCase();
		const score = scoreLiteLLMEntry(key, entry);
		const prevExact = byExact.get(lowerKey);
		let compact;

		if (!prevExact || score > prevExact.score) {
			compact = compactLiteLLMEntry(key, entry);
			byExact.set(lowerKey, { data: compact, score });
		}

		const base = lowerKey.slice(lowerKey.lastIndexOf("/") + 1);
		if (base && base.length >= 4 && !genericBaseNameRe.test(base)) {
			const prevBase = byBase.get(base);
			if (!prevBase || score > prevBase.score) {
				compact ??= compactLiteLLMEntry(key, entry);
				byBase.set(base, { data: compact, score });
			}
		}
	}

	return { byExact, byBase };
}

async function fetchLiteLLMCatalog(parentSignal) {
	for (const url of litellmPricingUrls) {
		const controller = new AbortController();
		const onParentAbort = () => controller.abort();
		parentSignal?.addEventListener("abort", onParentAbort, { once: true });
		const timeout = setTimeout(() => controller.abort(), litellmFetchTimeoutMs);
		try {
			const response = await fetchUsage(url, controller.signal);
			if (response.ok) {
				const raw = await response.json();
				if (raw && typeof raw === "object") return buildLiteLLMIndex(raw);
			} else {
				await response.body?.cancel();
			}
		} catch {
			// Fall through to the backup URL or graceful degradation.
		} finally {
			clearTimeout(timeout);
			parentSignal?.removeEventListener("abort", onParentAbort);
		}
	}
	return null;
}

function getLiteLLMIndex(signal) {
	const now = Date.now();
	if (litellmIndexCache && now < litellmIndexExpiresAt) {
		return Promise.resolve(litellmIndexCache);
	}
	if (!litellmIndexPromise) {
		litellmIndexPromise = fetchLiteLLMCatalog(signal)
			.then((index) => {
				if (index) {
					litellmIndexCache = index;
					litellmIndexExpiresAt = Date.now() + litellmCacheTtlMs;
				}
				return index ?? litellmIndexCache;
			})
			.finally(() => {
				litellmIndexPromise = null;
			});
	}
	return litellmIndexPromise;
}

function addStrippedCandidates(target, value) {
	let current = value;
	for (let step = 0; step < 2; step++) {
		const next = current.replace(effortSuffixRe, "").replace(dateSuffixRe, "");
		if (next === current) break;
		target.add(next);
		current = next;
	}
}

function pickBestMatch(candidates, index) {
	let best = null;
	for (const candidate of candidates) {
		const exact = index.byExact.get(candidate);
		if (exact && (!best || exact.score > best.score)) best = exact;
		if (!candidate.includes("/")) {
			const base = index.byBase.get(candidate);
			if (base && (!best || base.score > best.score)) best = base;
		}
	}
	if (best) return best.data;

	for (const candidate of candidates) {
		const base = index.byBase.get(candidate);
		if (base && (!best || base.score > best.score)) best = base;
	}
	return best?.data ?? null;
}

function lookupLiteLLMModel(rawId, index) {
	if (!index || typeof rawId !== "string") return null;
	const trimmed = rawId.trim().toLowerCase();
	if (!trimmed) return null;

	const resolved = privateModelAliases.get(trimmed) ?? trimmed;
	const directCandidates = new Set([resolved]);
	const parts = resolved.split("/");
	const last = parts.at(-1);
	if (last) directCandidates.add(last);

	// Handle multi-segment proxy paths such as nvidia/v2/moonshotai/kimi-k3_1-pro/max.
	for (let i = parts.length - 1; i >= 0; i--) {
		const part = parts[i];
		if (part.length >= 5 && !genericBaseNameRe.test(part)) {
			directCandidates.add(part);
		}
	}

	// Normalize version separators (e.g. kimi-k3_1-pro -> kimi-k3.1-pro, claude-opus-4.6 -> claude-opus-4-6).
	const normalizedCandidates = new Set(directCandidates);
	for (const candidate of directCandidates) {
		const dotted = candidate.replace(/(\d)_(\d)/g, "$1.$2");
		normalizedCandidates.add(dotted);
		if (dotted.startsWith("claude-")) {
			normalizedCandidates.add(dotted.replace(/(\d)\.(\d)/g, "$1-$2"));
		}
	}

	// Phase 1: Exact / base match before stripping suffixes so distinct edition names stay intact.
	const directMatch = pickBestMatch(normalizedCandidates, index);
	if (directMatch) return directMatch;

	// Phase 2: Strip reasoning effort / date suffixes only when the full ID is absent from LiteLLM.
	const strippedCandidates = new Set();
	for (const candidate of normalizedCandidates) {
		addStrippedCandidates(strippedCandidates, candidate);
	}
	return pickBestMatch(strippedCandidates, index);
}

function buildModelCatalogFromIds(modelIds, index) {
	if (!index) return undefined;
	const catalog = {};
	for (const modelId of modelIds) {
		const match = lookupLiteLLMModel(modelId, index);
		if (match) catalog[modelId] = match;
	}
	return Object.keys(catalog).length > 0 ? catalog : undefined;
}

function buildModelCatalog(profile, index) {
	if (!index) return undefined;
	const modelIds = new Set();
	for (const row of profile.modelUsage) {
		if (row?.model) modelIds.add(row.model);
	}
	for (const day of profile.contributions) {
		for (const client of day.clients ?? []) {
			for (const model of Object.keys(client.models ?? {})) {
				modelIds.add(model);
			}
		}
	}
	return buildModelCatalogFromIds(modelIds, index);
}

async function loadLegacyProfile(signal) {
	const profile = await readUsage(await fetchUsage(legacyProfileUrl, signal));
	if (profile === null || profile.user?.isPrivate) return null;
	if (!profile.user || !profile.stats || !profile.dateRange ||
		!Array.isArray(profile.contributions) || !Array.isArray(profile.modelUsage)) {
		throw new Error("Invalid Tokens profile response");
	}
	return profile;
}

async function loadPricingOnly(url, signal) {
	const modelsParam = url?.searchParams.get("models");
	const requestedIds = modelsParam
		? [...new Set(modelsParam.split(",").map((id) => id.trim()).filter(Boolean))].slice(0, 200)
		: [];

	if (requestedIds.length > 0) {
		const litellmIndex = await getLiteLLMIndex(signal).catch(() => null);
		return { modelCatalog: buildModelCatalogFromIds(requestedIds, litellmIndex) ?? {} };
	}

	// Allow standalone `/api/tokens/?pricing=1` inspection without explicit model list.
	const [modelsData, litellmIndex] = await Promise.all([
		fetchUsage(`${publicProfileUrl}/models`, signal).then(readUsage).catch(() => null),
		getLiteLLMIndex(signal).catch(() => null),
	]);
	const ids = Array.isArray(modelsData?.models)
		? modelsData.models.map((row) => row?.model).filter(Boolean)
		: [];
	return { modelCatalog: buildModelCatalogFromIds(ids, litellmIndex) ?? {} };
}

async function loadFallbackProfile(signal) {
	const [legacy, litellmIndex] = await Promise.all([
		loadLegacyProfile(signal),
		getLiteLLMIndex(signal).catch(() => null),
	]);
	if (legacy === null) return null;
	const modelCatalog = buildModelCatalog(legacy, litellmIndex);
	return modelCatalog ? { ...legacy, modelCatalog } : legacy;
}

function jsonResponse(data, status, maxAge = 60) {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			"Content-Type": "application/json; charset=utf-8",
			"Cache-Control": status === 200 ? `public, max-age=${maxAge}` : "no-store",
		},
	});
}

function parseRequestUrl(context) {
	const rawUrl = context?.request?.url;
	if (!rawUrl) return null;
	try {
		return new URL(rawUrl);
	} catch {
		return null;
	}
}

export async function onRequestGet(context) {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 10000);
	try {
		const url = parseRequestUrl(context);
		if (url?.searchParams.get("pricing") === "1") {
			const payload = await loadPricingOnly(url, controller.signal);
			return jsonResponse(payload, 200, 3600);
		}

		const profile = await loadFallbackProfile(controller.signal);
		if (profile === null) return jsonResponse({ error: "Tokens profile not found" }, 404);
		return jsonResponse(profile, 200, 60);
	} catch (error) {
		console.error("Tokens API request failed", error);
		return jsonResponse({ error: "Tokens API unavailable" }, 502);
	} finally {
		clearTimeout(timeout);
		controller.abort();
	}
}
