export async function onRequestGet() {
	try {
		const upstream = await fetch("https://tokens.ci/api/users/Pimeng", {
			headers: { Accept: "application/json" },
		});
		const contentType = upstream.headers.get("Content-Type") ?? "";

		if (upstream.ok && contentType.includes("application/json")) {
			return new Response(upstream.body, {
				headers: {
					"Content-Type": "application/json; charset=utf-8",
					"Cache-Control": "public, max-age=60",
				},
			});
		}
	} catch (error) {
		console.error("Tokens API request failed", error);
	}

	return new Response(JSON.stringify({ error: "Tokens API unavailable" }), {
		status: 502,
		headers: {
			"Content-Type": "application/json; charset=utf-8",
			"Cache-Control": "no-store",
		},
	});
}
