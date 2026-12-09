// 字体配置
export const fontConfig = {
	// 是否启用自定义字体功能
	enable: true,
	// 外部 CDN 字体保持异步加载，不阻塞首屏渲染
	preload: false,
	// 当前选择的字体组合：大标题 Azonix（英文/数字）+ 正文/小字号 GoogleSans + MiSans VF（中文）
	selected: ["google-sans", "azonix", "misans-vf"],

	fonts: {
		system: {
			id: "system",
			name: "系统字体",
			src: "",
			family:
				"system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif",
		},

		// Azonix 英文字体（自托管 OpenType，仅 ~12KB，国内直连零延迟）
		azonix: {
			id: "azonix",
			name: "Azonix",
			src: "/assets/fonts/Azonix/azonix.css",
			family: "Azonix",
			display: "swap" as const,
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

	// 全局字体回退（中文回退 MiSans）
	fallback: [
		'"MiSans"',
		"system-ui",
		"-apple-system",
		"BlinkMacSystemFont",
		'"Segoe UI"',
		"sans-serif",
	],
};
