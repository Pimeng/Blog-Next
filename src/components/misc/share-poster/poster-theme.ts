export type PosterTheme = "dark" | "light";

export interface PosterPalette {
	bg: string;
	bgTransparent: string;
	surface: string;
	ink: string;
	inkSecondary: string;
	inkMuted: string;
	accent: string;
	accentSoft: string;
	accentZero: string;
	sageSoft: string;
	sageZero: string;
	border: string;
	badgeBg: string;
	badgeBorder: string;
	qrBg: string;
	qrDark: string;
}

export const POSTER_FONTS = {
	display: '"Azonix", "GoogleSans", "MiSans VF", "MiSans", sans-serif',
	body: '"GoogleSans", "MiSans VF", "MiSans", system-ui, sans-serif',
	mono: '"JetBrains Mono Variable", ui-monospace, monospace',
} as const;

export const PALETTES: Record<PosterTheme, PosterPalette> = {
	dark: {
		bg: "#161412",
		bgTransparent: "rgba(22, 20, 18, 0)",
		surface: "#1f1c19",
		ink: "#f4f0ea",
		inkSecondary: "#b5aca3",
		inkMuted: "#847b72",
		accent: "#ee7c37",
		accentSoft: "rgba(238, 124, 55, 0.16)",
		accentZero: "rgba(238, 124, 55, 0)",
		sageSoft: "rgba(82, 191, 166, 0.14)",
		sageZero: "rgba(82, 191, 166, 0)",
		border: "rgba(240, 236, 230, 0.1)",
		badgeBg: "rgba(22, 20, 18, 0.72)",
		badgeBorder: "rgba(240, 236, 230, 0.18)",
		qrBg: "#ffffff",
		qrDark: "#161412",
	},
	light: {
		bg: "#faf8f5",
		bgTransparent: "rgba(250, 248, 245, 0)",
		surface: "#ffffff",
		ink: "#1c1917",
		inkSecondary: "#544d47",
		inkMuted: "#7f766d",
		accent: "#df6c27",
		accentSoft: "rgba(238, 124, 55, 0.14)",
		accentZero: "rgba(238, 124, 55, 0)",
		sageSoft: "rgba(47, 150, 128, 0.12)",
		sageZero: "rgba(47, 150, 128, 0)",
		border: "rgba(28, 25, 23, 0.1)",
		badgeBg: "rgba(250, 248, 245, 0.86)",
		badgeBorder: "rgba(28, 25, 23, 0.12)",
		qrBg: "#ffffff",
		qrDark: "#1c1917",
	},
};

export function detectSiteTheme(): PosterTheme {
	if (typeof document === "undefined") return "dark";
	return document.documentElement.classList.contains("dark") ? "dark" : "light";
}
