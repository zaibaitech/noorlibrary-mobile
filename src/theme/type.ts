import type { TextStyle } from "react-native";
import { hasArabic } from "../lib/search";

/** Font files loaded in app/_layout.tsx. */
export const fonts = {
  serif: "Literata_400Regular",
  serifItalic: "Literata_400Regular_Italic",
  serifBold: "Literata_600SemiBold",
  arabic: "ScheherazadeNew_400Regular",
  arabicBold: "ScheherazadeNew_700Bold",
};

/** The type scale. Literata for anything bookish, the system font for interface text. */
export const type = {
  display: { fontFamily: fonts.serifBold, fontSize: 28, lineHeight: 36 },
  title: { fontFamily: fonts.serifBold, fontSize: 22, lineHeight: 30 },
  heading: { fontFamily: fonts.serifBold, fontSize: 19, lineHeight: 26 },
  bookTitle: { fontFamily: fonts.serifBold, fontSize: 15, lineHeight: 20 },
  body: { fontSize: 15, lineHeight: 23 },
  label: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  caption: { fontSize: 13, lineHeight: 18 },
} satisfies Record<string, TextStyle>;

/** Arabic letters are smaller and taller than Latin ones at the same size, so each step has an Arabic partner. */
const arabicType: Record<keyof typeof type, TextStyle> = {
  display: { fontFamily: fonts.arabicBold, fontSize: 32, lineHeight: 52 },
  title: { fontFamily: fonts.arabicBold, fontSize: 26, lineHeight: 42 },
  heading: { fontFamily: fonts.arabicBold, fontSize: 22, lineHeight: 36 },
  bookTitle: { fontFamily: fonts.arabicBold, fontSize: 18, lineHeight: 28 },
  body: { fontFamily: fonts.arabic, fontSize: 18, lineHeight: 32 },
  label: { fontSize: 15, lineHeight: 24, fontWeight: "600" },
  caption: { fontSize: 13, lineHeight: 20 },
};

/** Style for a piece of text: the right face for its script, and its own reading direction. */
export function textStyle(step: keyof typeof type, text: string | undefined, align?: "start" | "center", rtlScreen = false): TextStyle {
  const arabic = hasArabic(text);
  return {
    ...(arabic ? arabicType[step] : type[step]),
    writingDirection: arabic ? "rtl" : "ltr",
    textAlign: align === "center" ? "center" : arabic || rtlScreen ? "right" : "left",
    includeFontPadding: false,
  };
}
