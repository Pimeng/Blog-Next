const publicProfileUrl = "https://tokens.ci/api/v1/users/Pimeng";
const legacyProfileUrl = "https://tokens.ci/api/users/Pimeng";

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

async function loadLegacyProfile(signal) {
	const profile = await readUsage(await fetchUsage(legacyProfileUrl, signal));
	if (profile === null || profile.user?.isPrivate) return null;
	if (!profile.user || !profile.stats || !profile.dateRange ||
		!Array.isArray(profile.contributions) || !Array.isArray(profile.modelUsage)) {
		throw new Error("Invalid Tokens profile response");
	}
	return profile;
}

async function loadProfile(signal) {
	const response = await fetchUsage(publicProfileUrl, signal);
	const routeMissing = response.status === 404 && !isJson(response);
	const summary = await readUsage(response);
	// Before the v1 deployment, the route itself returns an HTML 404.
	if (routeMissing) return loadLegacyProfile(signal);
	if (summary === null) return null;

	// The legacy endpoint is still the source of session, submission and per-client data.
	const [daily, models, legacy] = await Promise.all([
		fetchUsage(`${publicProfileUrl}/daily`, signal).then(readUsage),
		fetchUsage(`${publicProfileUrl}/models`, signal).then(readUsage),
		loadLegacyProfile(signal).catch(() => null),
	]);
	if (daily === null || models === null) return null;
	if (!summary.stats || !summary.dateRange || !Array.isArray(daily.daily) ||
		!Array.isArray(models.models)) {
		throw new Error("Invalid Tokens public API response");
	}

	const clientsByDate = new Map(legacy?.contributions.map(({ date, clients }) => [date, clients]));
	return {
		user: { isPrivate: false },
		stats: {
			...summary.stats,
			sessionCount: legacy?.stats.sessionCount,
			submissionCount: legacy?.stats.submissionCount,
		},
		dateRange: summary.dateRange,
		updatedAt: summary.updatedAt,
		clients: legacy?.clients,
		contributions: daily.daily.map(({ date, tokens, cost, tokenBreakdown }) => ({
			date,
			totals: { tokens, cost },
			tokenBreakdown,
			clients: clientsByDate.get(date) ?? [],
		})),
		modelUsage: models.models,
	};
}

function jsonResponse(data, status) {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			"Content-Type": "application/json; charset=utf-8",
			"Cache-Control": status === 200 ? "public, max-age=60" : "no-store",
		},
	});
}

export async function onRequestGet() {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 10000);
	try {
		const profile = await loadProfile(controller.signal);
		if (profile === null) return jsonResponse({ error: "Tokens profile not found" }, 404);
		return jsonResponse(profile, 200);
	} catch (error) {
		console.error("Tokens API request failed", error);
		return jsonResponse({ error: "Tokens API unavailable" }, 502);
	} finally {
		clearTimeout(timeout);
		controller.abort();
	}
}
