import type { Usage } from "./tokens-usage";

const kimiPro = "kimi-k3.1-pro";
const modelAliases = new Map([
	["k3.1-pro", kimiPro],
	["choosec/kimi-k3.1-pro", kimiPro],
	["kimi-k3.1-pro-ta", kimiPro],
	["moonshotai/kimi-k3_1-pro", kimiPro],
	["nvidia/v2/moonshotai/kimi-k3_1-pro/max", kimiPro],
	["fuck-api/v2/moonshotai/kimi-k3_1-pro/max", kimiPro],
	["gemini-3.8-flash-n", "gemini-3.8-flash"],
	["gemini-4-argon-trial", "gemini-4-argon"],
]);

// Effort suffixes are scoped to their base model so edition names stay distinct.
const reasoningEffortVariants = [
	{ base: "claude-opus-5-5", levels: ["low", "medium", "high", "xhigh", "max"] },
	{ base: "deepseek-v4.1-flash", levels: ["minimal", "low", "medium", "high", "xhigh", "max", "ultra"] },
	{ base: "gemini-4-hydrogen", levels: ["low", "medium", "high", "xhigh", "tiered-high", "tiered-xhigh"] },
	{ base: "glm-5.3-flash", levels: ["ultra"] },
];

const clientAssets = "/assets/images/tokens-clients";
// These three additional marks come from @lobehub/icons-static-svg 1.107.0.
const modelAssets = "/assets/images/tokens-models";
const modelFamilies = [
	{ prefix: "gpt-", namespaces: ["openai"], icon: `${clientAssets}/client-openai.jpg` },
	{ prefix: "claude-", namespaces: ["anthropic"], icon: `${clientAssets}/client-claude.jpg` },
	{ prefix: "kimi-", namespaces: ["moonshotai"], icon: `${clientAssets}/client-kimi.png` },
	{ prefix: "deepseek-", namespaces: ["deepseek", "deepseek-ai"], icon: `${modelAssets}/deepseek-color.svg` },
	{ prefix: "gemini-", namespaces: ["google"], icon: `${modelAssets}/gemini-color.svg` },
	{ prefix: "glm-", namespaces: ["zai-org", "z-ai"], icon: `${modelAssets}/zai.svg` },
];

type ModelUsage = Usage & { model: string };
export type MergedModelUsage = ModelUsage & { icon?: string; sources: ModelUsage[] };

function identifyModel(original: string) {
	const id = original.trim().toLowerCase();
	const resolved = modelAliases.get(id) ?? id;
	const slash = resolved.lastIndexOf("/");
	const name = resolved.slice(slash + 1);
	const family = modelFamilies.find(({ prefix }) => name.startsWith(prefix));
	const namespace = resolved.slice(0, slash);
	if (!family || (slash !== -1 && !family.namespaces.includes(namespace))) {
		return { model: original, icon: family?.icon };
	}

	const canonicalName = modelAliases.get(name) ?? name;
	const variant = reasoningEffortVariants.find(({ base, levels }) =>
		canonicalName.startsWith(`${base}-`) && levels.includes(canonicalName.slice(base.length + 1)),
	);

	return { model: variant?.base ?? canonicalName, icon: family.icon };
}

export function mergeModelUsage(rows: readonly ModelUsage[]): MergedModelUsage[] {
	const merged = new Map<string, MergedModelUsage>();
	for (const row of rows) {
		const { model, icon } = identifyModel(row.model);
		let usage = merged.get(model);
		if (!usage) {
			usage = { model, icon, sources: [], tokens: 0, cost: 0 };
			merged.set(model, usage);
		}

		usage.tokens += row.tokens;
		usage.cost += row.cost;

		const source = usage.sources.find(({ model }) => model === row.model);
		if (source) {
			source.tokens += row.tokens;
			source.cost += row.cost;
		} else {
			const entry = { model: row.model, tokens: row.tokens, cost: row.cost };
			if (row.model === model) usage.sources.unshift(entry);
			else usage.sources.push(entry);
		}
	}

	return [...merged.values()].sort((a, b) => b.tokens - a.tokens);
}
