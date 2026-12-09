import { h } from "hastscript";

function createHiddenError(message) {
	return h("div", { class: "hidden" }, message);
}

function parseOptions(rawOptions) {
	if (!rawOptions) return { options: [], error: 'Missing "options" attribute.' };

	try {
		const parsed = JSON.parse(rawOptions);
		if (!Array.isArray(parsed)) {
			return { options: [], error: '"options" must be a JSON array.' };
		}

		const options = parsed
			.map((item) => {
				const rawOs = item?.os;
				const os = Array.isArray(rawOs)
					? rawOs.map((v) => String(v || "").trim().toLowerCase()).filter(Boolean)
					: typeof rawOs === "string" && rawOs.trim()
						? [rawOs.trim().toLowerCase()]
						: [];
				return {
					label: String(item?.label || "").trim(),
					description: String(item?.description || "").trim(),
					code: String(item?.code || "").replace(/\r\n/g, "\n"),
					os,
				};
			})
			.filter((item) => item.label && item.code);

		if (options.length === 0) {
			return {
				options: [],
				error: '"options" must contain at least one item with "label" and "code".',
			};
		}

		return { options, error: null };
	} catch (error) {
		return {
			options: [],
			error: `Invalid "options" JSON: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
}

export function CodeGroupComponent(properties, children) {
	if (Array.isArray(children) && children.length !== 0) {
		return createHiddenError(
			'Invalid directive. ("code-group" must be leaf type "::code-group{...}")',
		);
	}

	const { options, error } = parseOptions(properties.options);
	if (error) {
		return createHiddenError(error);
	}

	const title = String(properties.title || "命令切换").trim();
	const description = String(properties.description || "").trim();
	const language = String(properties.language || "text").trim();
	const defaultLabel = String(properties.default || "").trim();
	const groupId = `CG${Math.random().toString(36).slice(2, 8)}`;
	const defaultIndex = Math.max(
		0,
		options.findIndex((item) => item.label === defaultLabel),
	);
	const initialOption = options[defaultIndex] || options[0];
	const optionsJson = JSON.stringify(options);

	return h("section", { id: groupId, class: "code-group-card not-prose", "data-code-group": "" }, [
		h("style", `
			#${groupId} {
				margin: 1.25rem 0 1.5rem;
				border: 1px solid var(--border);
				border-radius: 0.85rem;
				background: var(--surface);
				overflow: hidden;
			}
			#${groupId} .cg-top {
				display: flex;
				flex-wrap: wrap;
				align-items: center;
				justify-content: space-between;
				gap: 0.65rem;
				padding: 0.7rem 0.9rem;
				background: var(--bg-subtle);
				border-bottom: 1px solid var(--border);
			}
			#${groupId} .cg-head {
				display: flex;
				flex-direction: column;
				gap: 0.15rem;
				min-width: 0;
			}
			#${groupId} .cg-title {
				font-size: 0.88rem;
				font-weight: 700;
				color: var(--ink);
				display: flex;
				align-items: center;
				gap: 0.45rem;
			}
			#${groupId} .cg-title::before {
				content: "";
				width: 0.25rem;
				height: 0.9rem;
				border-radius: 999px;
				background: var(--accent-vivid);
				flex-shrink: 0;
			}
			#${groupId} .cg-desc {
				font-size: 0.78rem;
				color: var(--ink-muted);
			}
			#${groupId} .cg-toolbar {
				display: flex;
				align-items: center;
				gap: 0.5rem;
				flex-wrap: wrap;
			}
			#${groupId} .cg-tabs {
				display: inline-flex;
				align-items: center;
				gap: 0.2rem;
				padding: 0.2rem;
				border-radius: 0.6rem;
				background: var(--surface);
				border: 1px solid var(--border);
			}
			#${groupId} .cg-tab {
				border: 0;
				border-radius: 0.42rem;
				padding: 0.28rem 0.68rem;
				background: transparent;
				color: var(--ink-secondary);
				cursor: pointer;
				transition: all 0.16s ease;
				font: inherit;
				font-size: 0.78rem;
				font-weight: 600;
			}
			#${groupId} .cg-tab:hover {
				color: var(--ink);
				background: var(--bg-subtle);
			}
			#${groupId} .cg-tab[data-active="true"] {
				background: var(--accent-vivid);
				color: #ffffff;
			}
			#${groupId} .cg-copy {
				display: inline-flex;
				align-items: center;
				gap: 0.3rem;
				border: 1px solid var(--border-strong);
				border-radius: 0.55rem;
				padding: 0.32rem 0.68rem;
				background: var(--surface);
				color: var(--ink-secondary);
				cursor: pointer;
				font: inherit;
				font-size: 0.76rem;
				font-weight: 500;
				transition: all 0.16s ease;
			}
			#${groupId} .cg-copy:hover {
				border-color: var(--accent-border);
				color: var(--accent);
				background: var(--accent-soft);
			}
			#${groupId} .cg-codebody {
				padding: 0.9rem 1rem;
				overflow-x: auto;
				background: var(--codeblock-bg);
			}
			#${groupId} .cg-code {
				margin: 0;
				color: var(--ink);
				font-size: 0.86rem;
				line-height: 1.65;
				white-space: pre-wrap;
				word-break: break-all;
				font-family: var(--font-mono);
			}
			#${groupId} .cg-code-line {
				display: block;
				min-height: 1.65em;
			}
			#${groupId} .cg-tok-cmd { color: var(--accent); font-weight: 600; }
			#${groupId} .cg-tok-flag { color: #b45309; }
			#${groupId} .cg-tok-key { color: #15803d; }
			#${groupId} .cg-tok-value { color: #c2410c; }
			#${groupId} .cg-tok-str { color: #0f766e; }
			#${groupId} .cg-tok-comment { color: var(--ink-muted); font-style: italic; }
			#${groupId} .cg-tok-plain { color: var(--ink); }
			:root.dark #${groupId} .cg-tok-flag { color: #f5b971; }
			:root.dark #${groupId} .cg-tok-key { color: #86efac; }
			:root.dark #${groupId} .cg-tok-value { color: #fdba74; }
			:root.dark #${groupId} .cg-tok-str { color: #5eead4; }
			#${groupId} .cg-note {
				padding: 0.55rem 0.95rem;
				font-size: 0.76rem;
				color: var(--ink-muted);
				border-top: 1px solid var(--border);
				background: var(--surface);
			}
			#${groupId} .cg-note:empty {
				display: none;
			}
		`),
		h("div", { class: "cg-top" }, [
			h("div", { class: "cg-head" }, [
				h("div", { class: "cg-title" }, title),
				description ? h("div", { class: "cg-desc" }, description) : null,
			].filter(Boolean)),
			h("div", { class: "cg-toolbar" }, [
				h(
					"div",
					{ class: "cg-tabs", role: "tablist", "aria-label": title },
					options.map((item, index) =>
						h(
							"button",
							{
								type: "button",
								class: "cg-tab",
								"data-cg-tab": "",
								"data-index": String(index),
								"data-active": String(index === defaultIndex),
								"aria-pressed": String(index === defaultIndex),
							},
							item.label,
						),
					),
				),
				h(
					"button",
					{
						type: "button",
						class: "cg-copy",
						"data-cg-copy": "",
					},
					"复制",
				),
			]),
		]),
		h("div", { class: "cg-codebody", "data-cg-language": language }, [
			h("pre", { class: "cg-code", "data-cg-code": "" }, initialOption.code),
		]),
		h("div", { class: "cg-note", "data-cg-description": "" }, initialOption.description),
		h("script", { type: "text/javascript" }, `
			(() => {
				const root = document.getElementById("${groupId}");
				if (!root || root.dataset.bound === "true") return;
				root.dataset.bound = "true";

				const options = ${optionsJson};
				const tabs = Array.from(root.querySelectorAll("[data-cg-tab]"));
				const codeEl = root.querySelector("[data-cg-code]");
				const descriptionEl = root.querySelector("[data-cg-description]");
				const copyButton = root.querySelector("[data-cg-copy]");
				let activeIndex = ${defaultIndex};

				const escapeHtml = (input) =>
					String(input)
						.replaceAll("&", "&amp;")
						.replaceAll("<", "&lt;")
						.replaceAll(">", "&gt;");

				const renderHighlightedCode = (text) => {
					if (!codeEl) return;
					const highlightLine = (line) => {
						const trimmed = line.trimStart();
						if (trimmed.startsWith("#")) {
							return '<span class="cg-tok-comment">' + escapeHtml(line) + "</span>";
						}
						const parts = line.match(/"[^"]*"|'[^']*'|\\S+|\\s+/g) || [];
						let tokenIndex = 0;
						return parts.map((part) => {
							if (/^\\s+$/.test(part)) return escapeHtml(part);
							if ((part.startsWith('"') && part.endsWith('"')) || (part.startsWith("'") && part.endsWith("'"))) {
								tokenIndex += 1;
								return '<span class="cg-tok-str">' + escapeHtml(part) + "</span>";
							}
							if (part.startsWith("#")) {
								tokenIndex += 1;
								return '<span class="cg-tok-comment">' + escapeHtml(part) + "</span>";
							}
							if (part.includes("=") && !part.startsWith("-")) {
								tokenIndex += 1;
								const eqPos = part.indexOf("=");
								return '<span class="cg-tok-key">' + escapeHtml(part.slice(0, eqPos)) + '</span><span class="cg-tok-plain">=</span><span class="cg-tok-value">' + escapeHtml(part.slice(eqPos + 1)) + "</span>";
							}
							const cls = tokenIndex++ === 0 ? "cg-tok-cmd" : part.startsWith("-") ? "cg-tok-flag" : "cg-tok-plain";
							return '<span class="' + cls + '">' + escapeHtml(part) + "</span>";
						}).join("");
					};
					codeEl.innerHTML = String(text).replace(/\\r\\n/g, "\\n").split("\\n")
						.map((line) => '<span class="cg-code-line">' + highlightLine(line) + "</span>")
						.join("");
				};

				const render = (index) => {
					activeIndex = index;
					const current = options[index];
					if (!current) return;
					for (const tab of tabs) {
						const isActive = Number(tab.dataset.index) === index;
						tab.dataset.active = String(isActive);
						tab.setAttribute("aria-pressed", String(isActive));
					}
					renderHighlightedCode(current.code);
					if (descriptionEl) descriptionEl.textContent = current.description || "";
				};

				const detectBrowserOs = () => {
					const raw = (navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || "").toLowerCase();
					if (raw.includes("win")) return "windows";
					if (raw.includes("mac") && !raw.includes("iphone") && !raw.includes("ipad")) return "macos";
					return "linux";
				};

				const hasOsTags = options.some((opt) => Array.isArray(opt.os) && opt.os.length > 0);
				const findIndexByOs = (osKey) => options.findIndex((opt) => Array.isArray(opt.os) && opt.os.includes(osKey));

				for (const tab of tabs) {
					tab.addEventListener("click", () => {
						const idx = Number(tab.dataset.index || 0);
						render(idx);
						const chosenOs = options[idx]?.os?.[0];
						if (chosenOs) {
							window.dispatchEvent(new CustomEvent("blog-os-change", { detail: { os: chosenOs, source: "${groupId}" } }));
						}
					});
				}

				if (hasOsTags) {
					const detected = detectBrowserOs();
					const matched = findIndexByOs(detected);
					if (matched !== -1) {
						activeIndex = matched;
					}
					window.addEventListener("blog-os-change", (event) => {
						const detail = event?.detail;
						if (!detail || detail.source === "${groupId}") return;
						const nextIdx = findIndexByOs(detail.os);
						if (nextIdx !== -1) {
							render(nextIdx);
						}
					});
				}

				if (copyButton) {
					copyButton.addEventListener("click", async () => {
						const text = options[activeIndex]?.code || "";
						if (!text) return;
						try {
							await navigator.clipboard.writeText(text);
							copyButton.textContent = "已复制";
						} catch (_) {
							copyButton.textContent = "失败";
						}
						setTimeout(() => { copyButton.textContent = "复制"; }, 1500);
					});
				}

				render(activeIndex);
			})();
		`),
	]);
}
