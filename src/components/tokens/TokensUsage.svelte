<script lang="ts">
	import { onMount } from "svelte";
	import DatePicker from "@/components/common/DatePicker.svelte";
	import SegmentedControl from "@/components/common/SegmentedControl.svelte";
	import {
		formatContextWindow,
		formatModelName,
		formatPricePerMillion,
		groupModelUsage,
		mergeModelUsage,
		type MergedModelUsage,
	} from "@/utils/tokens-models";
	import ModelUsagePopover from "./ModelUsagePopover.svelte";
	import {
		getTokensProfile,
		loadTokensModelCatalog,
		type Contribution,
		type TokenBreakdown,
		type TokensProfile,
		type Usage,
	} from "@/utils/tokens-usage";

	const categories = [
		{ key: "input", label: "输入", color: "#358b76" },
		{ key: "output", label: "输出", color: "#597fd4" },
		{ key: "cacheRead", label: "缓存读取", color: "var(--accent-vivid)" },
		{ key: "cacheWrite", label: "缓存写入", color: "#a877cb" },
		{ key: "reasoning", label: "推理", color: "#c36878" },
	] as const;
	const number = new Intl.NumberFormat("zh-CN");
	const tokenUnits = [
		{ id: "zh-CN", label: "万 / 亿", name: "中文单位（万、亿）" },
		{ id: "en-US", label: "K / M / B", name: "英文单位（K、M、B）" },
		{ id: "exact", label: "完整数值", name: "完整数值" },
	] as const;
	const modelSortOptions = [
		{ id: "tokens", label: "按 Tokens" },
		{ id: "cost", label: "按费用" },
		{ id: "family", label: "按模型系列" },
	] as const;
	// Icons from missuo/tokens, with its license alongside the files in public/.
	const clientIcons = new Map([
		["dsh", "client-dsh.png"],
		["codex", "client-openai.jpg"],
		["copilot", "client-copilot.jpg"],
		["kimi", "client-kimi.png"],
		["claude", "client-claude.jpg"],
		["antigravity", "client-antigravity.png"],
		["opencode", "client-opencode.png"],
		["zcode", "client-zcode.png"],
	]);
	const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
	const timestamp = new Intl.DateTimeFormat("zh-CN", {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: "Asia/Shanghai",
	});
	const modelLimit = 8;

	let status = $state<"loading" | "ready" | "error" | "private">("loading");
	let profile = $state.raw<TokensProfile | null>(null);
	let selectedDate = $state("");
	let tokenUnit = $state<(typeof tokenUnits)[number]["id"]>("zh-CN");
	let showAllModels = $state(false);
	let modelSort = $state<(typeof modelSortOptions)[number]["id"]>("tokens");
	let refreshing = $state(false);
	let refreshFeedback = $state("");
	let mounted = false;

	const tokenNumber = $derived(tokenUnit === "exact"
		? number
		: new Intl.NumberFormat(tokenUnit, { notation: "compact", maximumFractionDigits: 2 }));
	const activity = $derived([...(profile?.contributions ?? [])].sort((a, b) => b.date.localeCompare(a.date)));
	const usedClients = $derived([...new Set([
		...(profile?.clients ?? []),
		...activity.flatMap((day) => day.clients.map(({ client }) => client)),
	])]);
	const activityByDate = $derived(new Map(activity.map((day) => [day.date, day])));
	const recordedDates = $derived(new Set(activityByDate.keys()));
	const selectedDay = $derived(activityByDate.get(selectedDate));
	const recentDays = $derived(getRecentDays(profile?.dateRange.end ?? activity[0]?.date, activityByDate));
	const peak = $derived(Math.max(0, ...recentDays.map((day) => day.tokens)));
	const modelsByTokens = $derived(mergeModelUsage(profile?.modelUsage ?? [], profile?.modelCatalog));
	const models = $derived(modelSort === "cost"
		? [...modelsByTokens].sort((a, b) => b.cost - a.cost)
		: modelsByTokens);
	const modelMetric = $derived(modelSort === "cost" ? "cost" : "tokens");
	const modelMaximum = $derived(models[0]?.[modelMetric] || 1);
	const modelLists = $derived(modelSort === "family"
		? groupModelUsage(modelsByTokens)
		: [{ name: "", models: showAllModels ? models : models.slice(0, modelLimit) }]);
	const summaryBreakdown = $derived(profile && {
		input: profile.stats.inputTokens,
		output: profile.stats.outputTokens,
		cacheRead: profile.stats.cacheReadTokens,
		cacheWrite: profile.stats.cacheWriteTokens,
		reasoning: profile.stats.reasoningTokens,
	});

	function getRecentDays(end: string | undefined, usage: Map<string, Contribution>) {
		const endTime = Date.parse(`${end}T00:00:00Z`);
		if (!Number.isFinite(endTime)) return [];

		return Array.from({ length: 30 }, (_, index) => {
			const day = new Date(endTime);
			day.setUTCDate(day.getUTCDate() - (29 - index));
			const date = day.toISOString().slice(0, 10);
			return { date, tokens: usage.get(date)?.totals.tokens ?? 0, active: usage.has(date) };
		});
	}

	async function load(refresh = false) {
		refreshing = refresh;
		refreshFeedback = "";
		if (!profile) status = "loading";
		try {
			const data = await getTokensProfile(refresh);
			if (!mounted) return;
			profile = data;
			if (!data) {
				status = "private";
				return;
			}
			const earliestDate = data.dateRange.start ?? activity.at(-1)?.date ?? "";
			const latestDate = data.dateRange.end ?? activity[0]?.date ?? "";
			if (!selectedDate || selectedDate < earliestDate || selectedDate > latestDate) {
				selectedDate = activity[0]?.date ?? "";
			}
			status = "ready";
			if (refresh) refreshFeedback = "已刷新";
			if (!data.modelCatalog) {
				void loadTokensModelCatalog(data).then((modelCatalog) => {
					if (mounted && modelCatalog && profile === data) {
						profile = { ...data, modelCatalog };
					}
				});
			}
		} catch {
			if (!mounted) return;
			if (profile) refreshFeedback = "刷新失败，请重试";
			else status = "error";
		} finally {
			if (mounted) refreshing = false;
		}
	}

	onMount(() => {
		mounted = true;
		void load();
		return () => {
			mounted = false;
		};
	});
</script>

{#snippet breakdown(values: TokenBreakdown)}
	{@const total = categories.reduce((sum, { key }) => sum + values[key], 0)}
	{#if total > 0}
		<div class="mb-4 flex h-2 overflow-hidden rounded-full" aria-hidden="true">
			{#each categories as { key, color } (key)}
				<div style:background-color={color} style:width={`${(values[key] / total) * 100}%`}></div>
			{/each}
		</div>
	{/if}
	<dl class="grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-3">
		{#each categories as { key, label, color } (key)}
			<div>
				<dt class="text-[var(--ink-muted)]">
					<span class="mr-1 inline-block size-2 rounded-full" style:background-color={color}></span>{label}
				</dt>
				<dd class="font-medium tabular-nums wrap-anywhere" title={number.format(values[key])}>{tokenNumber.format(values[key])}</dd>
			</div>
		{/each}
	</dl>
{/snippet}

{#snippet clientLabel(client: string)}
	{@const icon = clientIcons.get(client)}
	{#if icon}
		<img class="client-icon" src={`/assets/images/tokens-clients/${icon}`} width="20" height="20" alt="" loading="lazy" decoding="async" />
	{:else}
		<span class="client-icon-fallback" aria-hidden="true">{client.slice(0, 1).toUpperCase()}</span>
	{/if}
	<span class="wrap-anywhere">{client}</span>
{/snippet}

<div class="space-y-5 text-[var(--ink)]">
	<header class="tea-card tea-tool-header">
		<div class="tea-tool-bar">
			<h1>Tokens 用量</h1>
			<div class="tea-tool-meta">
				<a class="tokens-profile" href="https://tokens.ci/u/Pimeng" target="_blank" rel="noopener noreferrer">前往 Tokens.CI 查看 ↗</a>
				<span role="status">{refreshFeedback}</span>
			</div>
			<button
				class="tea-tool-action disabled:opacity-60"
				type="button"
				disabled={status === "loading" || refreshing}
				onclick={() => load(true)}
			>
				<svg class:animate-spin={refreshing} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M3 12a9 9 0 0 1 15.4-6.4L21 8m0-5v5h-5M21 12a9 9 0 0 1-15.4 6.4L3 16m0 5v-5h5" />
				</svg>
				{refreshing ? "刷新中" : "刷新"}
			</button>
			<SegmentedControl class="tea-tool-switch" label="Token 显示单位" options={tokenUnits} bind:value={tokenUnit} />
		</div>
	</header>

	{#if status === "loading"}
		<p class="tea-card p-5 text-sm text-[var(--ink-muted)]" role="status">正在加载 Tokens 用量…</p>
	{:else if status === "error"}
		<div class="tea-card flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
			<p role="alert">暂时无法获取 Tokens 用量。</p>
			<button class="tokens-control" type="button" onclick={() => load()}>重试</button>
		</div>
	{:else if status === "private"}
		<p class="tea-card p-5 text-sm" role="status">该账号的 Tokens 用量未公开或暂不可用。</p>
	{:else if profile && summaryBreakdown}
		<section class="tea-card p-5 sm:p-7" aria-labelledby="tokens-summary">
			<div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
				<h2 id="tokens-summary" class="text-xl font-semibold">累计用量</h2>
				{#if profile.stats.submissionCount !== undefined}
					<p class="ml-auto text-sm text-[var(--ink-muted)] tabular-nums">已提交 {number.format(profile.stats.submissionCount)} 次</p>
				{/if}
			</div>
			<p class="mt-1 text-sm text-[var(--ink-muted)]">
				{#if profile.dateRange.start && profile.dateRange.end}
					{profile.dateRange.start} 至 {profile.dateRange.end}
				{/if}
				{#if profile.updatedAt && Number.isFinite(Date.parse(profile.updatedAt))}
					<span class="block">更新于 {timestamp.format(new Date(profile.updatedAt))}<span class="whitespace-nowrap">（北京时间）</span></span>
				{/if}
			</p>
			<dl class="mt-5 grid grid-cols-2 gap-4 tabular-nums sm:grid-cols-3">
				<div class="col-span-2 sm:col-span-1">
					<dt class="text-sm text-[var(--ink-muted)]">总 Tokens</dt>
					<dd class="text-xl font-semibold" title={number.format(profile.stats.totalTokens)}>{tokenNumber.format(profile.stats.totalTokens)}</dd>
				</div>
				<div>
					<dt class="text-sm text-[var(--ink-muted)]">估算费用（USD）</dt>
					<dd class="text-base font-semibold sm:text-xl">{dollars.format(profile.stats.totalCost)}</dd>
				</div>
				<div>
					{#if profile.stats.sessionCount !== undefined}
						<dt class="text-sm text-[var(--ink-muted)]">会话数</dt>
						<dd class="text-base font-semibold sm:text-xl">{number.format(profile.stats.sessionCount)}</dd>
						<dd class="mt-0.5 text-xs text-[var(--ink-muted)]">活跃 {number.format(profile.stats.activeDays)} 天</dd>
					{:else}
						<dt class="text-sm text-[var(--ink-muted)]">活跃天数</dt>
						<dd class="text-base font-semibold sm:text-xl">{number.format(profile.stats.activeDays)}</dd>
					{/if}
				</div>
			</dl>
			<div class="tokens-divider mt-5 pt-5">
				<h3 class="mb-3 text-sm font-semibold">Token 构成</h3>
				{@render breakdown(summaryBreakdown)}
			</div>
		</section>

		<section class="tea-card p-5 sm:p-7" aria-labelledby="tokens-activity">
			<h2 id="tokens-activity" class="text-xl font-semibold">每日用量</h2>
			{#if activity.length}
				{#if recentDays.length}
					<p class="mt-1 text-sm text-[var(--ink-muted)]">近 30 天 · 单日峰值 <span class="whitespace-nowrap">{tokenNumber.format(peak)} Tokens</span></p>
					<div class="tokens-chart mt-4">
						{#each recentDays as day (day.date)}
							{@const height = Math.max(day.active ? 5 : 2, (day.tokens / (peak || 1)) * 100)}
							<button
								type="button"
								disabled={!day.active}
								aria-pressed={day.date === selectedDate}
								aria-label={`${day.date}，${tokenNumber.format(day.tokens)} Tokens`}
								title={`${day.date} · ${tokenNumber.format(day.tokens)} Tokens`}
								onclick={() => (selectedDate = day.date)}
							><span style:height={`${height}%`}></span></button>
						{/each}
					</div>
					<div class="mt-1 flex justify-between text-xs text-[var(--ink-muted)]">
						<span>{recentDays[0]?.date}</span>
						<span>{recentDays.at(-1)?.date}</span>
					</div>
				{/if}
				<div class="tokens-divider mt-5 pt-5">
					<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
						<h3 class="font-semibold">单日明细</h3>
						<div class="w-full sm:w-60">
							<DatePicker
								value={selectedDate}
								min={profile.dateRange.start ?? activity.at(-1)?.date ?? selectedDate}
								max={profile.dateRange.end ?? activity[0]?.date ?? selectedDate}
								markedDates={recordedDates}
								markedDateLabel="有 Token 用量记录"
								onselect={(date) => (selectedDate = date)}
							/>
						</div>
					</div>
					{#if selectedDay}
						<p class="mb-3 text-sm font-medium tabular-nums" title={number.format(selectedDay.totals.tokens)}>
							{tokenNumber.format(selectedDay.totals.tokens)} Tokens · {dollars.format(selectedDay.totals.cost)}
						</p>
						{@render breakdown(selectedDay.tokenBreakdown)}
						{#each selectedDay.clients as client (client.client)}
							<div class="tokens-divider mt-4 pt-3">
								<h4 class="mb-2 flex items-center gap-2 text-sm font-semibold">{@render clientLabel(client.client)}</h4>
								{@render modelTable(Object.entries(client.models).map(([model, usage]) => ({ model, ...usage })).sort((a, b) => b.tokens - a.tokens))}
							</div>
						{/each}
					{:else}
						<p class="text-sm text-[var(--ink-muted)]" role="status">这一天暂无用量记录。</p>
					{/if}
				</div>
			{:else}
				<p class="mt-2 text-sm text-[var(--ink-muted)]">暂无每日用量记录。</p>
			{/if}
		</section>

		<section class="tea-card p-5 sm:p-7" aria-labelledby="tokens-models">
			<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
				<h2 id="tokens-models" class="text-xl font-semibold">累计模型用量</h2>
				{#if models.length > 1}
					<SegmentedControl class="w-full sm:w-auto" label="模型排序方式" options={modelSortOptions} bind:value={modelSort} />
				{/if}
			</div>
			{#if models.length}
				<div class="space-y-5">
					{#each modelLists as list (list.name)}
						<div>
							{#if list.name}
								<h3 class="tokens-divider mb-3 flex items-center gap-2 pt-3 text-sm font-semibold">
									{#if list.models[0]?.icon}
										<img class="model-icon" src={list.models[0].icon} width="18" height="18" alt="" loading="lazy" decoding="async" />
									{/if}
									{list.name}
								</h3>
							{/if}
							<ol class="space-y-3" aria-label={list.name || "累计模型用量"}>
								{#each list.models as model (model.model)}
									{@render modelRow(model, Boolean(list.name))}
								{/each}
							</ol>
						</div>
					{/each}
				</div>
				{#if modelSort !== "family" && models.length > modelLimit}
					<button class="tokens-control mt-3 text-sm" type="button" aria-expanded={showAllModels} onclick={() => (showAllModels = !showAllModels)}>
						{showAllModels ? "收起模型" : `查看全部 ${models.length} 个模型`}
					</button>
				{/if}
			{:else}
				<p class="text-sm text-[var(--ink-muted)]">暂无模型用量记录。</p>
			{/if}
		</section>
		{#if usedClients.length}
			<section class="tea-card p-5 sm:p-7" aria-labelledby="tokens-clients">
				<h2 id="tokens-clients" class="mb-3 text-xl font-semibold">已使用的客户端</h2>
				<ul class="flex flex-wrap gap-2">
					{#each usedClients as client (client)}
						<li class="client-chip">
							{@render clientLabel(client)}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
</div>

{#snippet modelRow(model: MergedModelUsage, grouped: boolean)}
	{@const name = formatModelName(model, grouped)}
	<li class="model-usage">
		<div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
			<div class="flex min-w-0 items-center gap-2 font-medium">
				{#if !grouped}
					{#if model.icon}
						<img class="model-icon" src={model.icon} width="18" height="18" alt="" loading="lazy" decoding="async" />
					{:else}
						<span class="model-icon model-icon-fallback" aria-hidden="true">{model.model.slice(0, 1).toUpperCase()}</span>
					{/if}
				{/if}
				<span class="wrap-anywhere" title={name === model.model ? undefined : model.model}>{name}</span>
			</div>
			<div class="ml-auto inline-flex flex-wrap items-center justify-end gap-1 tabular-nums max-[360px]:text-xs">
				<span class="whitespace-nowrap" class:text-[var(--ink-muted)]={modelSort === "cost"} title={number.format(model.tokens)}>{tokenNumber.format(model.tokens)} Tokens</span>
				{#if model.sources.length > 1 || model.pricing}
					<ModelUsagePopover model={model.model} merged={model.sources.length > 1}>
						{@render modelDetails(model)}
					</ModelUsagePopover>
				{/if}
				<span class="whitespace-nowrap" class:text-[var(--ink-muted)]={modelSort !== "cost"}>· {dollars.format(model.cost)}</span>
			</div>
		</div>
		<div class="model-track" aria-hidden="true">
			<div style:width={`${(model[modelMetric] / modelMaximum) * 100}%`}></div>
		</div>
	</li>
{/snippet}

{#snippet modelTable(rows: (Usage & { model: string })[])}
	<table class="usage-table w-full text-sm tabular-nums">
		<thead class="text-[var(--ink-muted)]">
			<tr>
				<th scope="col" class="pb-2 text-left font-medium">模型</th>
				<th scope="col" class="pb-2 text-right font-medium">Tokens</th>
				<th scope="col" class="pb-2 text-right font-medium">费用</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.model)}
				<tr class="tokens-divider">
					<th scope="row" class="wrap-anywhere py-2 pr-2 text-left font-medium">{row.model}</th>
					<td class="py-2 text-right" title={number.format(row.tokens)}>{tokenNumber.format(row.tokens)}</td>
					<td class="py-2 pl-2 text-right">{dollars.format(row.cost)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/snippet}

{#snippet modelDetails(model: MergedModelUsage)}
	{@const pricing = model.pricing}
	{@const hasUnpricedSource = model.sources.some((source) => source.tokens > 0 && source.cost === 0)}
	{#if pricing}
		<div class="space-y-2">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div class="flex flex-wrap items-center gap-1.5">
					<span class="font-semibold">模型信息</span>
					{#if pricing.provider}
						<span class="pricing-badge">{pricing.provider}</span>
					{/if}
				</div>
				{#if pricing.source}
					<a class="tokens-profile" href={pricing.source} target="_blank" rel="noopener noreferrer">官方定价 ↗</a>
				{/if}
			</div>
			<dl class="space-y-1 text-[var(--ink-secondary)]">
				<div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
					<dt>LiteLLM ID</dt>
					<dd class="font-mono text-[var(--ink)] wrap-anywhere">{pricing.litellmKey}</dd>
				</div>
				{#if model.sources.length === 1 && model.sources[0].model !== pricing.litellmKey}
					<div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
						<dt>原始模型 ID</dt>
						<dd class="font-mono text-[var(--ink)] wrap-anywhere">{model.sources[0].model}</dd>
					</div>
				{/if}
			</dl>
			{#if pricing.inputCostPerToken !== undefined || pricing.outputCostPerToken !== undefined || pricing.maxInputTokens !== undefined}
				<dl class="pricing-grid">
					{#if pricing.inputCostPerToken !== undefined}
						<div>
							<dt>输入 / 1M</dt>
							<dd>{formatPricePerMillion(pricing.inputCostPerToken)}</dd>
						</div>
					{/if}
					{#if pricing.outputCostPerToken !== undefined}
						<div>
							<dt>输出 / 1M</dt>
							<dd>{formatPricePerMillion(pricing.outputCostPerToken)}</dd>
						</div>
					{/if}
					{#if pricing.cacheReadCostPerToken !== undefined}
						<div>
							<dt>缓存读 / 1M</dt>
							<dd>{formatPricePerMillion(pricing.cacheReadCostPerToken)}</dd>
						</div>
					{/if}
					{#if pricing.cacheWriteCostPerToken !== undefined}
						<div>
							<dt>缓存写 / 1M</dt>
							<dd>{formatPricePerMillion(pricing.cacheWriteCostPerToken)}</dd>
						</div>
					{/if}
					{#if pricing.maxInputTokens !== undefined}
						<div>
							<dt>上下文</dt>
							<dd title={number.format(pricing.maxInputTokens)}>{formatContextWindow(pricing.maxInputTokens)}</dd>
						</div>
					{/if}
					{#if pricing.maxOutputTokens !== undefined}
						<div>
							<dt>最大输出</dt>
							<dd title={number.format(pricing.maxOutputTokens)}>{formatContextWindow(pricing.maxOutputTokens)}</dd>
						</div>
					{/if}
				</dl>
			{/if}
			<p class="text-[var(--ink-muted)]">参考单价与上下文来自 LiteLLM 定价表。</p>
		</div>
	{/if}
	{#if model.sources.length > 1}
		<div class:tokens-divider={Boolean(pricing)} class:mt-3={Boolean(pricing)} class:pt-3={Boolean(pricing)}>
			<table class="usage-table w-full text-xs tabular-nums">
				<caption class="mb-2 text-left font-semibold">合并明细</caption>
				<thead class="text-[var(--ink-secondary)]">
					<tr>
						<th scope="col" class="pb-1 pr-2 text-left font-medium">原始模型 ID</th>
						<th scope="col" class="pb-1 text-right font-medium">Tokens</th>
						<th scope="col" class="pb-1 text-right font-medium">费用（USD）</th>
					</tr>
				</thead>
				<tbody>
					{#each model.sources as source (source.model)}
						<tr class="tokens-divider">
							<th scope="row" class="py-1.5 pr-2 text-left font-normal wrap-anywhere">
								{#if source.model.toLowerCase() === model.model.toLowerCase()}
									<span class="block text-[var(--amber)]">本体</span>
								{/if}
								{source.model}
							</th>
							<td class="py-1.5 text-right">{number.format(source.tokens)}</td>
							<td class="py-1.5 pl-2 text-right">{dollars.format(source.cost)}</td>
						</tr>
					{/each}
				</tbody>
				<tfoot class="font-semibold">
					<tr class="tokens-divider">
						<th scope="row" class="pt-2 text-left">合计</th>
						<td class="pt-2 text-right">{number.format(model.tokens)}</td>
						<td class="pt-2 pl-2 text-right">{dollars.format(model.cost)}</td>
					</tr>
				</tfoot>
			</table>
			<p class="mt-2 text-[var(--ink-secondary)]">费用按 API 返回的原始估算值相加，再显示到美分。</p>
			{#if hasUnpricedSource}
				<p class="mt-1 text-[var(--ink-muted)]">部分自定义或中转模型 ID 未被上游计费表识别，API 返回费用为 $0。</p>
			{/if}
		</div>
	{/if}
{/snippet}

<style>
	.usage-table td {
		white-space: nowrap;
	}

	.usage-table td:last-child {
		width: 24%;
	}

	@media (max-width: 480px) {
		.usage-table {
			font-size: 0.75rem;
		}
	}

	.tokens-profile {
		color: var(--ink-secondary);
		text-decoration: underline;
		text-decoration-color: var(--link-underline);
		text-underline-offset: 0.2em;
	}

	.tokens-profile:hover {
		color: var(--link-hover);
	}

	.pricing-badge {
		display: inline-flex;
		align-items: center;
		padding: 0.1rem 0.4rem;
		border-radius: 999px;
		background: var(--bg-subtle);
		color: var(--ink-secondary);
		font-family: var(--font-mono);
		font-size: 0.68rem;
		line-height: 1.3;
	}

	.pricing-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.45rem 0.6rem;
		padding: 0.5rem 0.6rem;
		border-radius: 0.45rem;
		background: var(--bg-subtle);
		font-variant-numeric: tabular-nums;
	}

	.pricing-grid dt {
		color: var(--ink-muted);
		font-size: 0.68rem;
	}

	.pricing-grid dd {
		color: var(--ink);
		font-weight: 600;
	}

	.model-track {
		height: 0.5rem;
		margin-top: 0.35rem;
		overflow: hidden;
		border-radius: 999px;
		background: var(--bg-subtle);
	}

	.model-track > div {
		height: 100%;
		border-radius: inherit;
		background: var(--accent-vivid);
	}

	.model-icon {
		width: 1.125rem;
		height: 1.125rem;
		flex: none;
		border-radius: 0.275rem;
		object-fit: contain;
	}

	.model-icon[src$="/zai.svg"] {
		padding: 0.15rem;
		background: white;
	}

	.model-icon-fallback {
		display: grid;
		place-items: center;
		background: var(--bg-subtle);
		color: var(--ink-secondary);
		font-size: 0.7rem;
	}

	.client-chip {
		display: inline-flex;
		min-width: 0;
		align-items: center;
		gap: 0.45rem;
		padding: 0.4rem 0.65rem;
		border: 1px solid var(--border);
		border-radius: 0.55rem;
		font-size: 0.875rem;
		font-weight: 500;
	}

	.client-icon,
	.client-icon-fallback {
		width: 1.25rem;
		height: 1.25rem;
		flex: none;
		border-radius: 0.3rem;
	}

	.client-icon {
		object-fit: cover;
	}

	.client-icon-fallback {
		display: grid;
		place-items: center;
		background: var(--bg-subtle);
		color: var(--ink-secondary);
		font-size: 0.75rem;
	}

	.tokens-divider {
		border-top: 1px solid var(--border);
	}

	.tokens-control {
		cursor: pointer;
		border: 1px solid var(--border);
		border-radius: 0.55rem;
		padding: 0.35rem 0.6rem;
		background: var(--card-bg);
		color: var(--ink);
	}

	.tokens-control:hover {
		border-color: var(--accent-vivid);
	}

	.tokens-chart {
		display: grid;
		grid-template-columns: repeat(30, minmax(0, 1fr));
		gap: clamp(1px, 0.45vw, 5px);
		height: 7rem;
	}

	.tokens-chart button {
		display: flex;
		align-items: end;
		height: 100%;
		border-radius: 3px;
		cursor: pointer;
	}

	.tokens-chart button:disabled {
		cursor: default;
	}

	.tokens-chart span {
		width: 100%;
		border-radius: 3px 3px 0 0;
		background: color-mix(in oklab, var(--accent-vivid) 48%, var(--card-bg));
	}

	.tokens-chart button:disabled span {
		background: var(--border);
	}

	.tokens-chart button:not(:disabled):is(:hover, :focus-visible, [aria-pressed="true"]) span {
		background: var(--accent-vivid);
	}
</style>
