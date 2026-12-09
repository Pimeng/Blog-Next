// 字体配置
export const fontConfig = {
	// 是否启用自定义字体功能
	enable: true,
	// 外部 CDN 字体保持异步加载，不阻塞首屏渲染
	preload: false,
	// 当前选择的字体组合：GoogleSans（英文/数字优先）+ MiSans VF（中文）
	selected: ["google-sans", "misans-vf"],

	fonts: {
		system: {
			id: "system",
			name: "系统字体",
			src: "",
			family:
				"system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif",
		},

		// GoogleSans 可变字体（自托管 Latin 子集，仅 ~55KB，国内直连零延迟）
		"google-sans": {
			id: "google-sans",
			name: "GoogleSans",
			src: "/assets/fonts/GoogleSans/google-sans.css",
			family: "GoogleSans",
			display: "swap" as const,
		},

		// MiSans VF 可变字体（从 jsDelivr CDN 动态异步加载，CSS 内声明名称为 "MiSans VF"）
		"misans-vf": {
			id: "misans-vf",
			name: "MiSans",
			src: "https://cdn.jsdelivr.net/npm/misans@5.0.0/lib/Normal/MiSansVF.min.css",
			family: "MiSans VF",
			display: "swap" as const,
		},
	},

	// 全局字体回退（确保 GoogleSans 始终优先于 MiSans）
	fallback: [
		'"MiSans"',
		"system-ui",
		"-apple-system",
		"BlinkMacSystemFont",
		'"Segoe UI"',
		"sans-serif",
	],
};
