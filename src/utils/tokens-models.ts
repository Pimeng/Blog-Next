import type { ModelCatalogEntry, Usage } from "./tokens-usage";

// Private / third-party relay aliases not present in LiteLLM's pricing catalog.
const privateModelAliases = new Map([
	["k3.1-pro", "kimi-k3.1-pro"],
	["k3.2-flash", "kimi-k3.2-flash"],
	["kimi-k3.1-pro-ta", "kimi-k3.1-pro"],
	["gemini-3.8-flash-n", "gemini-3.8-flash"],
	["gemini-4-argon-trial", "gemini-4-argon"],
]);

const effortSuffixRe =
	/-(?:tiered-(?:minimal|low|medium|high|xhigh|max|ultra)|minimal|low|medium|high|xhigh|max|ultra|thinking)$/;

const clientAssets = "/assets/images/tokens-clients";
// These three additional marks come from @lobehub/icons-static-svg 1.107.0.
const modelAssets = "/assets/images/tokens-models";

type ModelFamily = {
	name: string;
	prefixes: readonly string[];
	providers?: readonly string[];
	icon?: string;
};

const modelFamilies: readonly ModelFamily[] = [
	{ name: "GPT", prefixes: ["gpt-", "o1-", "o3-", "o4-"], providers: ["openai"], icon: `${clientAssets}/client-openai.jpg` },
	{ name: "Claude", prefixes: ["claude-"], providers: ["anthropic"], icon: `${clientAssets}/client-claude.jpg` },
	{ name: "Kimi", prefixes: ["kimi-"], providers: ["moonshot"], icon: `${clientAssets}/client-kimi.png` },
	{ name: "DeepSeek", prefixes: ["deepseek-"], providers: ["deepseek"], icon: `${modelAssets}/deepseek-color.svg` },
	{ name: "Gemini", prefixes: ["gemini-"], providers: ["gemini"], icon: `${modelAssets}/gemini-color.svg` },
	{ name: "GLM", prefixes: ["glm-"], providers: ["zai", "zhipu"], icon: `${modelAssets}/zai.svg` },
	{ name: "Qwen", prefixes: ["qwen-", "qwq-"], providers: ["qwen"] },
	{ name: "Grok", prefixes: ["grok-"], providers: ["xai"] },
	{ name: "Mistral", prefixes: ["mistral-", "codestral-", "devstral-"], providers: ["mistral"] },
	{ name: "MiniMax", prefixes: ["minimax-"], providers: ["minimax"] },
];

type ModelUsage = Usage & { model: string };
export type MergedModelUsage = ModelUsage & {
	family?: string;
	icon?: string;
	pricing?: ModelCatalogEntry;
	sources: ModelUsage[];
};

function findFamily(modelId: string, provider?: string): ModelFamily | undefined {
	const segments = modelId.toLowerCase().split("/");
	for (let i = segments.length - 1; i >= 0; i--) {
		const segment = segments[i];
		const match = modelFamilies.find(({ prefixes }) =>
			prefixes.some((prefix) => segment.startsWith(prefix)),
		);
		if (match) return match;
	}
	if (provider) {
		const normalizedProvider = provider.toLowerCase();
		return modelFamilies.find(({ providers }) => providers?.includes(normalizedProvider));
	}
	return undefined;
}

function normalizeSegment(segment: string): string {
	const dotted = segment.replace(/(\d)_(\d)/g, "$1.$2");
	return dotted.startsWith("claude-") ? dotted.replace(/(\d)\.(\d)/g, "$1-$2") : dotted;
}

function extractFallbackModelId(original: string): { id: string; family?: ModelFamily } {
	const trimmed = original.trim().toLowerCase();
	const resolved = privateModelAliases.get(trimmed) ?? trimmed;
	const segments = resolved.split("/");

	for (let i = segments.length - 1; i >= 0; i--) {
		const normalized = normalizeSegment(segments[i]);
		const aliased = privateModelAliases.get(normalized) ?? normalized;
		const family = modelFamilies.find(({ prefixes }) =>
			prefixes.some((prefix) => aliased.startsWith(prefix)),
		);
		if (family) return { id: aliased, family };
	}

	return { id: resolved };
}

function identifyModel(
	original: string,
	catalog: Readonly<Record<string, ModelCatalogEntry>> | undefined,
	knownBaseModels: ReadonlySet<string>,
) {
	const trimmed = original.trim().toLowerCase();
	const aliased = privateModelAliases.get(trimmed);
	const pricing = catalog?.[original] ?? catalog?.[trimmed] ?? (aliased ? catalog?.[aliased] : undefined);

	if (pricing) {
		const family = findFamily(pricing.canonicalId, pricing.provider) ?? findFamily(original);
		return { model: pricing.canonicalId, family: family?.name, icon: family?.icon, pricing };
	}

	// Offline / uncataloged fallback: only strip effort suffixes when the base model also appears in usage.
	const { id, family } = extractFallbackModelId(original);
	if (!family) return { model: original };

	const stripped = id.replace(effortSuffixRe, "");
	const canonical = stripped !== id && knownBaseModels.has(stripped) ? stripped : id;
	return { model: canonical, family: family.name, icon: family.icon };
}

export function mergeModelUsage(
	rows: readonly ModelUsage[],
	catalog?: Readonly<Record<string, ModelCatalogEntry>>,
): MergedModelUsage[] {
	const knownBaseModels = new Set<string>();
	for (const row of rows) {
		const { id, family } = extractFallbackModelId(row.model);
		if (family) knownBaseModels.add(id);
	}
	if (catalog) {
		for (const entry of Object.values(catalog)) {
			knownBaseModels.add(entry.canonicalId);
		}
	}

	const merged = new Map<string, MergedModelUsage>();
	for (const row of rows) {
		const { model, family, icon, pricing } = identifyModel(row.model, catalog, knownBaseModels);
		let usage = merged.get(model);
		if (!usage) {
			usage = { model, family, icon, pricing, sources: [], tokens: 0, cost: 0 };
			merged.set(model, usage);
		} else if (!usage.pricing && pricing) {
			usage.pricing = pricing;
		}

		usage.tokens += row.tokens;
		usage.cost += row.cost;

		const source = usage.sources.find(({ model: sourceModel }) => sourceModel === row.model);
		if (source) {
			source.tokens += row.tokens;
			source.cost += row.cost;
		} else {
			const entry = { model: row.model, tokens: row.tokens, cost: row.cost };
			if (row.model.toLowerCase() === model) usage.sources.unshift(entry);
			else usage.sources.push(entry);
		}
	}

	for (const usage of merged.values()) {
		const [onlySource, secondSource] = usage.sources;
		if (onlySource && !secondSource) usage.model = onlySource.model;
	}

	return [...merged.values()].sort((a, b) => b.tokens - a.tokens);
}

export function groupModelUsage(models: readonly MergedModelUsage[]) {
	const groups = new Map<string, { name: string; tokens: number; models: MergedModelUsage[] }>();
	for (const model of models) {
		const name = model.family ?? "其他模型";
		let group = groups.get(name);
		if (!group) {
			group = { name, tokens: 0, models: [] };
			groups.set(name, group);
		}
		group.models.push(model);
		group.tokens += model.tokens;
	}
	return [...groups.values()].sort((a, b) => b.tokens - a.tokens);
}

const modelNameTerms = new Map([
	["cli", "CLI"],
	["oss", "OSS"],
	["ta", "TA"],
	["xhigh", "XHigh"],
	["gpt", "GPT"],
	["glm", "GLM"],
]);

export function formatModelName({ model, family }: MergedModelUsage, grouped: boolean): string {
	const familyInfo = modelFamilies.find(({ name }) => name === family);
	if (!familyInfo) return model;

	const segments = model.split("/");
	let matchedPrefix = "";
	const modelIndex = segments.findIndex((segment) => {
		const lower = segment.toLowerCase();
		const prefix = familyInfo.prefixes.find((candidate) => lower.startsWith(candidate));
		if (prefix) {
			matchedPrefix = prefix;
			return true;
		}
		return false;
	});

	const stripsFamilyPrefix = matchedPrefix === `${familyInfo.name.toLowerCase()}-`;
	const rawName = modelIndex < 0
		? model
		: segments.slice(modelIndex).join("/").slice(stripsFamilyPrefix ? matchedPrefix.length : 0);
	if (!rawName) return model;

	const versionedName = family === "Claude"
		? rawName.replace(/\b(\d+)-(\d+)(?=-|$)/, "$1.$2")
		: rawName.replace(/(\d)_(?=\d)/g, "$1.");
	const label = versionedName.split("/").map((segment) =>
		segment.toLowerCase().split(/[-_\s]+/).filter(Boolean).map((word) =>
			modelNameTerms.get(word) ?? (/^\d+[bm]$/.test(word) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)),
		).join(" "),
	).join(" / ");

	return grouped || !stripsFamilyPrefix ? label : `${family} ${label}`;
}

export function formatPricePerMillion(costPerToken: number): string {
	const perMillion = costPerToken * 1_000_000;
	if (perMillion === 0) return "$0";
	if (perMillion >= 1) return `$${Number(perMillion.toFixed(2))}`;
	if (perMillion >= 0.01) return `$${Number(perMillion.toFixed(3))}`;
	return `$${Number(perMillion.toFixed(4))}`;
}

export function formatContextWindow(tokens: number): string {
	if (tokens >= 1_000_000) {
		const millions = tokens % 1_000_000 !== 0 && tokens % 1_048_576 === 0
			? tokens / 1_048_576
			: tokens / 1_000_000;
		return `${Number(millions.toFixed(1))}M`;
	}
	if (tokens >= 1_000) {
		const thousands = tokens % 1_000 !== 0 && tokens % 1_024 === 0
			? tokens / 1_024
			: tokens / 1_000;
		return `${Math.round(thousands)}K`;
	}
	return String(tokens);
}
