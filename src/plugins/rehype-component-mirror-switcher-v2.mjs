import { h } from "hastscript";

function createHiddenError(message) {
	return h("div", { class: "hidden" }, message);
}

const OS_LABELS = {
	linux: "Linux",
	macos: "macOS",
	windows: "Windows",
};

const OS_ORDER = ["linux", "macos", "windows"];

function normalizeCodes(item) {
	const rawCodes = item?.codes;
	if (!rawCodes || typeof rawCodes !== "object" || Array.isArray(rawCodes)) {
		return null;
	}
	const result = {};
	for (const [k, v] of Object.entries(rawCodes)) {
		const key = String(k || "").trim().toLowerCase();
		const val = String(v || "").replace(/\r\n/g, "\n");
		if (key && val) result[key] = val;
	}
	return Object.keys(result).length > 0 ? result : null;
}

function parseOptions(rawOptions) {
	if (!rawOptions) return { options: [], osList: [], error: 'Missing "options" attribute.' };

	try {
		const parsed = JSON.parse(rawOptions);
		if (!Array.isArray(parsed)) {
			return { options: [], osList: [], error: '"options" must be a JSON array.' };
		}

		const osSet = new Set();
		const options = parsed
			.map((item) => {
				const codes = normalizeCodes(item);
				if (codes) {
					for (const key of Object.keys(codes)) osSet.add(key);
				}
				const fallbackCode = String(item?.code || "").replace(/\r\n/g, "\n") || (codes ? Object.values(codes)[0] : "");
				return {
					label: String(item?.label || "").trim(),
					value: String(item?.value || item?.probe || "").trim(),
					probe: String(item?.probe || item?.value || "").trim(),
					code: fallbackCode,
					codes,
				};
			})
			.filter((item) => item.label && item.code);

		if (options.length === 0) {
			return {
				options: [],
				osList: [],
				error: '"options" must contain at least one item with "label" and "code".',
			};
		}

		const osList = Array.from(osSet).sort((a, b) => {
			const ia = OS_ORDER.indexOf(a);
			const ib = OS_ORDER.indexOf(b);
			return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
		});

		return { options, osList, error: null };
	} catch (error) {
		return {
			options: [],
			osList: [],
			error: `Invalid "options" JSON: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
}

export function MirrorSwitcherComponent(properties, children) {
	if (Array.isArray(children) && children.length !== 0) {
		return createHiddenError(
			'Invalid directive. ("mirror-switcher" must be leaf type "::mirror-switcher{...}")',
		);
	}

	const { options, osList, error } = parseOptions(properties.options);
	if (error) {
		return createHiddenError(error);
	}

	const title = String(properties.title || "镜像可用性探测").trim();
	const description = String(properties.description || "").trim();
	const language = String(properties.language || "bash").trim();
	const defaultLabel = String(properties.default || "").trim();
	const timeout = Number.parseInt(String(properties.timeout || "3500"), 10);
	const switcherId = `MS${Math.random().toString(36).slice(2, 8)}`;

	const defaultIndex = Math.max(
		0,
		options.findIndex((item) => item.label === defaultLabel),
	);
	const initialOption = options[defaultIndex] || options[0];
	const initialOs = osList[0] || "";
	const initialCode = (initialOs && initialOption.codes?.[initialOs]) || initialOption.code;
	const safeTimeout = Number.isFinite(timeout) ? Math.max(1000, timeout) : 3500;
	const optionsJson = JSON.stringify(options);
	const osListJson = JSON.stringify(osList);

	return h("section", { id: switcherId, class: "mirror-switcher-card not-prose", "data-mirror-switcher": "" }, [
		h("style", `
			#${switcherId} {
				margin: 1.25rem 0 1.5rem;
				border: 1px solid var(--border);
				border-radius: 0.85rem;
				background: var(--surface);
				overflow: hidden;
			}
			#${switcherId} .ms-header {
				padding: 0.75rem 0.95rem;
				background: var(--bg-subtle);
				border-bottom: 1px solid var(--border);
			}
			#${switcherId} .ms-title-row {
				display: flex;
				align-items: center;
				justify-content: space-between;
				gap: 0.75rem;
				flex-wrap: wrap;
			}
			#${switcherId} .ms-title {
				font-size: 0.88rem;
				font-weight: 700;
				color: var(--ink);
				display: flex;
				align-items: center;
				gap: 0.45rem;
			}
			#${switcherId} .ms-title::before {
				content: "";
				width: 0.25rem;
				height: 0.9rem;
				border-radius: 999px;
				background: var(--accent-vivid);
				flex-shrink: 0;
			}
			#${switcherId} .ms-summary {
				font-size: 0.75rem;
				font-family: var(--font-mono);
				color: var(--ink-muted);
			}
			#${switcherId} .ms-desc {
				margin-top: 0.35rem;
				font-size: 0.78rem;
				color: var(--ink-muted);
				line-height: 1.5;
			}
			#${switcherId} .ms-bar {
				display: flex;
				align-items: center;
				justify-content: space-between;
				gap: 0.6rem;
				flex-wrap: wrap;
				padding: 0.65rem 0.95rem;
				border-bottom: 1px solid var(--border);
				background: var(--surface);
			}
			#${switcherId} .ms-options {
				display: flex;
				flex-wrap: wrap;
				gap: 0.35rem;
			}
			#${switcherId} .ms-option {
				display: inline-flex;
				align-items: center;
				gap: 0.4rem;
				border: 1px solid var(--border);
				border-radius: 0.5rem;
				padding: 0.3rem 0.65rem;
				background: var(--bg-subtle);
				color: var(--ink-secondary);
				cursor: pointer;
				transition: all 0.15s ease;
				font: inherit;
				font-size: 0.78rem;
				font-weight: 600;
			}
			#${switcherId} .ms-option:hover {
				border-color: var(--accent-border);
				color: var(--ink);
			}
			#${switcherId} .ms-option[data-active="true"] {
				border-color: var(--accent-vivid);
				background: var(--accent-soft);
				color: var(--accent);
			}
			#${switcherId} .ms-indicator {
				width: 0.5rem;
				height: 0.5rem;
				border-radius: 999px;
				display: inline-block;
				flex: none;
				background: var(--ink-faint);
			}
			#${switcherId} .ms-option[data-status="probing"] .ms-indicator {
				background: var(--accent-vivid);
				animation: ms-pulse-${switcherId} 1s ease-in-out infinite;
			}
			#${switcherId} .ms-option[data-status="ok"] .ms-indicator {
				background: #22c55e;
				box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.2);
			}
			#${switcherId} .ms-option[data-status="error"] .ms-indicator {
				background: #ef4444;
			}
			#${switcherId} .ms-copy {
				border: 1px solid var(--border-strong);
				border-radius: 0.5rem;
				padding: 0.3rem 0.68rem;
				background: var(--surface);
				color: var(--ink-secondary);
				cursor: pointer;
				font: inherit;
				font-size: 0.76rem;
				font-weight: 500;
				transition: all 0.15s ease;
				flex-shrink: 0;
			}
			#${switcherId} .ms-copy:hover {
				border-color: var(--accent-border);
				color: var(--accent);
				background: var(--accent-soft);
			}
			#${switcherId} .ms-actions {
				display: inline-flex;
				align-items: center;
				gap: 0.45rem;
				flex-wrap: wrap;
				margin-left: auto;
			}
			#${switcherId} .ms-os-tabs {
				display: inline-flex;
				align-items: center;
				gap: 0.15rem;
				padding: 0.15rem;
				border-radius: 0.5rem;
				background: var(--bg-subtle);
				border: 1px solid var(--border);
			}
			#${switcherId} .ms-os-tab {
				border: 0;
				border-radius: 0.36rem;
				padding: 0.2rem 0.52rem;
				background: transparent;
				color: var(--ink-muted);
				cursor: pointer;
				transition: all 0.15s ease;
				font: inherit;
				font-size: 0.72rem;
				font-weight: 600;
			}
			#${switcherId} .ms-os-tab:hover {
				color: var(--ink);
			}
			#${switcherId} .ms-os-tab[data-active="true"] {
				background: var(--accent-vivid);
				color: #ffffff;
			}
			#${switcherId} .ms-codebody {
				padding: 0.9rem 1rem;
				overflow-x: auto;
				background: var(--codeblock-bg);
			}
			#${switcherId} .ms-code {
				margin: 0;
				color: var(--ink);
				font-size: 0.85rem;
				line-height: 1.65;
				white-space: pre-wrap;
				font-family: var(--font-mono);
			}
			#${switcherId} .ms-code-line {
				display: grid;
				grid-template-columns: 1.75rem 1fr;
				gap: 0.6rem;
			}
			#${switcherId} .ms-ln {
				color: var(--ink-faint);
				user-select: none;
				text-align: right;
				padding-right: 0.5rem;
				border-right: 1px solid var(--border);
			}
			#${switcherId} .ms-code-content {
				white-space: pre-wrap;
				word-break: break-all;
			}
			#${switcherId} .ms-tok-cmd { color: var(--accent); font-weight: 600; }
			#${switcherId} .ms-tok-flag { color: #b45309; }
			#${switcherId} .ms-tok-key { color: #15803d; }
			#${switcherId} .ms-tok-value { color: var(--ink); }
			#${switcherId} .ms-tok-plain { color: var(--ink-muted); }
			:root.dark #${switcherId} .ms-tok-flag { color: #f5b971; }
			:root.dark #${switcherId} .ms-tok-key { color: #86efac; }
			#${switcherId} .ms-footnote {
				display: flex;
				flex-wrap: wrap;
				align-items: center;
				justify-content: space-between;
				gap: 0.5rem;
				padding: 0.55rem 0.95rem;
				font-size: 0.74rem;
				color: var(--ink-muted);
				border-top: 1px solid var(--border);
				background: var(--surface);
			}
			#${switcherId} .ms-current-val {
				font-family: var(--font-mono);
				color: var(--ink-secondary);
				font-size: 0.72rem;
			}
			@keyframes ms-pulse-${switcherId} {
				0%, 100% { transform: scale(0.75); opacity: 0.45; }
				50% { transform: scale(1.05); opacity: 1; }
			}
		`),
		h("div", { class: "ms-header" }, [
			h("div", { class: "ms-title-row" }, [
				h("div", { class: "ms-title" }, title),
				h("div", { class: "ms-summary", "data-ms-summary": "" }, "正在探测可达性…"),
			]),
			description ? h("div", { class: "ms-desc" }, description) : null,
		].filter(Boolean)),
		h("div", { class: "ms-bar" }, [
			h("div", { class: "ms-options", role: "tablist", "aria-label": title }, options.map((item, index) =>
				h("button", {
					type: "button",
					class: "ms-option",
					"data-ms-option": "",
					"data-index": String(index),
					"data-active": String(index === defaultIndex),
					"data-status": "probing",
					"aria-pressed": String(index === defaultIndex),
				}, [
					h("span", { class: "ms-indicator", "data-ms-indicator": "", "aria-hidden": "true" }),
					h("span", { class: "ms-option-label" }, item.label),
				]),
			)),
			h("div", { class: "ms-actions" }, [
				osList.length > 0
					? h("div", { class: "ms-os-tabs", role: "tablist", "aria-label": "操作系统切换" }, osList.map((osKey) =>
						h("button", {
							type: "button",
							class: "ms-os-tab",
							"data-ms-os": osKey,
							"data-active": String(osKey === initialOs),
							"aria-pressed": String(osKey === initialOs),
						}, OS_LABELS[osKey] || osKey),
					))
					: null,
				h("button", { type: "button", class: "ms-copy", "data-ms-copy": "" }, "复制命令"),
			].filter(Boolean)),
		]),
		h("div", { class: "ms-codebody", "data-ms-language": language }, [
			h("pre", { class: "ms-code", "data-ms-code": "" }, initialCode),
		]),
		h("div", { class: "ms-footnote" }, [
			h("span", { class: "ms-current-val", "data-ms-current-value": "" }, initialOption.value || ""),
			h("span", null, "浏览器本地探测结果仅供参考"),
		]),
		h("script", { type: "text/javascript" }, `
			(() => {
				const root = document.getElementById("${switcherId}");
				if (!root || root.dataset.bound === "true") return;
				root.dataset.bound = "true";

				const options = ${optionsJson};
				const osList = ${osListJson};
				const timeout = ${safeTimeout};
				const buttons = Array.from(root.querySelectorAll("[data-ms-option]"));
				const osButtons = Array.from(root.querySelectorAll("[data-ms-os]"));
				const summaryEl = root.querySelector("[data-ms-summary]");
				const currentValueEl = root.querySelector("[data-ms-current-value]");
				const codeNode = root.querySelector("[data-ms-code]");
				const copyButton = root.querySelector("[data-ms-copy]");
				let activeIndex = ${defaultIndex};
				let activeOs = ${JSON.stringify(initialOs)};
				let okCount = 0;
				let errorCount = 0;

				const detectBrowserOs = () => {
					const raw = (navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || "").toLowerCase();
					if (raw.includes("win")) return "windows";
					if (raw.includes("mac") && !raw.includes("iphone") && !raw.includes("ipad")) return "macos";
					return "linux";
				};

				const getActiveCode = (option) => {
					if (!option) return "";
					if (activeOs && option.codes && option.codes[activeOs]) {
						return option.codes[activeOs];
					}
					return option.code || "";
				};

				const escapeHtml = (input) =>
					String(input)
						.replaceAll("&", "&amp;")
						.replaceAll("<", "&lt;")
						.replaceAll(">", "&gt;");

				const renderCodeBlock = (text) => {
					if (!codeNode) return;
					const tokenClass = (token, index) => {
						if (index === 0) return "ms-tok-cmd";
						if (token.startsWith("-")) return "ms-tok-flag";
						if (token.includes("=")) {
							const eqPos = token.indexOf("=");
							return '<span class="ms-tok-key">' + escapeHtml(token.slice(0, eqPos)) + '</span><span class="ms-tok-plain">=</span><span class="ms-tok-value">' + escapeHtml(token.slice(eqPos + 1)) + "</span>";
						}
						return '<span class="ms-tok-value">' + escapeHtml(token) + "</span>";
					};
					const highlightLine = (line) => {
						const parts = line.match(/\\S+|\\s+/g) || [];
						let tokenIndex = 0;
						return parts.map((part) => {
							if (/^\\s+$/.test(part)) return escapeHtml(part);
							const klassOrHtml = tokenClass(part, tokenIndex++);
							if (klassOrHtml.includes("<span")) return klassOrHtml;
							return '<span class="' + klassOrHtml + '">' + escapeHtml(part) + "</span>";
						}).join("");
					};
					const lines = String(text).replace(/\\r\\n/g, "\\n").split("\\n");
					codeNode.innerHTML = lines.map((line, idx) =>
						'<div class="ms-code-line"><span class="ms-ln">' + (idx + 1) + '</span><span class="ms-code-content">' + highlightLine(line) + "</span></div>"
					).join("");
				};

				const renderActive = (index) => {
					activeIndex = index;
					for (const button of buttons) {
						const isActive = Number(button.dataset.index) === index;
						button.dataset.active = String(isActive);
						button.setAttribute("aria-pressed", String(isActive));
					}
					for (const osBtn of osButtons) {
						const isOsActive = osBtn.dataset.msOs === activeOs;
						osBtn.dataset.active = String(isOsActive);
						osBtn.setAttribute("aria-pressed", String(isOsActive));
					}
					const current = options[index];
					if (!current) return;
					if (currentValueEl) currentValueEl.textContent = current.value || "";
					renderCodeBlock(getActiveCode(current));
				};

				const setActiveOs = (osKey, broadcast = false) => {
					if (!osList.includes(osKey)) return;
					activeOs = osKey;
					renderActive(activeIndex);
					if (broadcast) {
						window.dispatchEvent(new CustomEvent("blog-os-change", { detail: { os: osKey, source: "${switcherId}" } }));
					}
				};

				const updateSummary = () => {
					if (!summaryEl) return;
					const pending = options.length - okCount - errorCount;
					summaryEl.textContent = pending > 0
						? "探测中 (" + pending + ")"
						: "可达 " + okCount + " / " + options.length;
				};

				const probe = async (option, index) => {
					const button = buttons[index];
					if (!button || !option?.probe) return;
					button.dataset.status = "probing";
					const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
					const timer = setTimeout(() => controller?.abort(), timeout);
					try {
						const target = new URL(option.probe, window.location.href);
						target.searchParams.set("__mirror_probe", Date.now().toString(36));
						await fetch(target.toString(), { method: "GET", mode: "no-cors", cache: "no-store", redirect: "follow", signal: controller?.signal });
						okCount += 1;
						button.dataset.status = "ok";
					} catch (_) {
						errorCount += 1;
						button.dataset.status = "error";
					} finally {
						clearTimeout(timer);
						updateSummary();
					}
				};

				for (const button of buttons) {
					button.addEventListener("click", () => renderActive(Number(button.dataset.index || 0)));
				}

				for (const osBtn of osButtons) {
					osBtn.addEventListener("click", () => setActiveOs(osBtn.dataset.msOs || "", true));
				}

				if (osList.length > 0) {
					const detected = detectBrowserOs();
					if (osList.includes(detected)) {
						activeOs = detected;
					}
					window.addEventListener("blog-os-change", (event) => {
						const detail = event?.detail;
						if (!detail || detail.source === "${switcherId}") return;
						if (osList.includes(detail.os)) {
							setActiveOs(detail.os, false);
						}
					});
				}

				if (copyButton) {
					copyButton.addEventListener("click", async () => {
						const text = getActiveCode(options[activeIndex]);
						if (!text) return;
						try {
							await navigator.clipboard.writeText(text);
							copyButton.textContent = "已复制";
						} catch (_) {
							copyButton.textContent = "复制失败";
						}
						setTimeout(() => { copyButton.textContent = "复制命令"; }, 1500);
					});
				}

				renderActive(${defaultIndex});
				updateSummary();
				Promise.allSettled(options.map((option, index) => probe(option, index)));
			})();
		`),
	]);
}
