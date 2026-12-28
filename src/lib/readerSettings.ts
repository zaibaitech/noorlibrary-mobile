export type ReaderTheme = "light" | "sepia" | "dark" | "system";
export type DisplayMode = "both" | "arabic" | "english";
export type LineSpacing = "compact" | "normal" | "relaxed";

/** Turn pages, or scroll the whole book. */
export type ReaderLayout = "pages" | "scroll";

/** "start" is flush left for English and flush right for Arabic. */
export type TextAlignment = "justify" | "start";

export type ReaderSettings = {
  layout: ReaderLayout;
  theme: ReaderTheme;
  arabicSize: number;
  translationSize: number;
  vowels: boolean;
  mode: DisplayMode;
  lineSpacing: LineSpacing;
  alignment: TextAlignment;
};

export const ARABIC_SIZE = { min: 18, max: 44, step: 2 };
export const TRANSLATION_SIZE = { min: 13, max: 30, step: 1 };

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  layout: "pages",
  theme: "system",
  arabicSize: 26,
  translationSize: 17,
  vowels: true,
  mode: "both",
  lineSpacing: "normal",
  alignment: "justify",
};

const themes: ReaderTheme[] = ["light", "sepia", "dark", "system"];
const modes: DisplayMode[] = ["both", "arabic", "english"];
const spacings: LineSpacing[] = ["compact", "normal", "relaxed"];

const clamp = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;

/** Validate stored settings, filling anything missing or invalid with defaults. */
export function sanitizeReaderSettings(raw: unknown): ReaderSettings {
  const r = raw && typeof raw === "object" ? (raw as Partial<Record<keyof ReaderSettings, unknown>>) : {};
  return {
    layout: r.layout === "scroll" ? "scroll" : DEFAULT_READER_SETTINGS.layout,
    theme: themes.includes(r.theme as ReaderTheme) ? (r.theme as ReaderTheme) : DEFAULT_READER_SETTINGS.theme,
    arabicSize: clamp(r.arabicSize, ARABIC_SIZE.min, ARABIC_SIZE.max, DEFAULT_READER_SETTINGS.arabicSize),
    translationSize: clamp(r.translationSize, TRANSLATION_SIZE.min, TRANSLATION_SIZE.max, DEFAULT_READER_SETTINGS.translationSize),
    vowels: typeof r.vowels === "boolean" ? r.vowels : DEFAULT_READER_SETTINGS.vowels,
    mode: modes.includes(r.mode as DisplayMode) ? (r.mode as DisplayMode) : DEFAULT_READER_SETTINGS.mode,
    lineSpacing: spacings.includes(r.lineSpacing as LineSpacing) ? (r.lineSpacing as LineSpacing) : DEFAULT_READER_SETTINGS.lineSpacing,
    alignment: r.alignment === "start" ? "start" : DEFAULT_READER_SETTINGS.alignment,
  };
}

/** Arabic needs more: vowelled letters reach almost 1.3 em up and 0.8 em down, and must not touch the next line. */
export function arabicLineHeightFactor(spacing: LineSpacing): number {
  return spacing === "compact" ? 1.9 : spacing === "relaxed" ? 2.35 : 2.1;
}

export function lineHeightFactor(spacing: LineSpacing): number {
  return spacing === "compact" ? 1.7 : spacing === "relaxed" ? 2.3 : 2.0;
}

export type ReaderPalette = {
  background: string;
  surface: string;
  text: string;
  secondary: string;
  muted: string;
  line: string;
  accent: string;
  accentText: string;
  highlight: string;
  dark: boolean;
};

export const PALETTES: Record<"light" | "sepia" | "dark", ReaderPalette> = {
  light: { background: "#f8f5ee", surface: "#fdfbf6", text: "#1e211e", secondary: "#3e433e", muted: "#5e625c", line: "#e5ded0", accent: "#164a39", accentText: "#faf7f0", highlight: "#f1e8d4", dark: false },
  sepia: { background: "#f4ecdc", surface: "#f9f3e7", text: "#3b2f22", secondary: "#54452f", muted: "#75644c", line: "#e2d4ba", accent: "#5b4523", accentText: "#fbf6ea", highlight: "#ecdec0", dark: false },
  dark: { background: "#1f1f1e", surface: "#262625", text: "#f0e9dc", secondary: "#e2dacc", muted: "#b8b0a2", line: "#3a3a37", accent: "#8ac6a8", accentText: "#101814", highlight: "#322b1e", dark: true },
};

export function resolvePalette(theme: ReaderTheme, systemDark: boolean): ReaderPalette {
  if (theme === "system") return systemDark ? PALETTES.dark : PALETTES.light;
  return PALETTES[theme];
}
