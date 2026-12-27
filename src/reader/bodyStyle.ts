import type { TextStyle } from "react-native";
import { lineHeightFactor, type ReaderSettings } from "../lib/readerSettings";
import { fonts } from "../theme/type";

export type BodyStyle = TextStyle & { fontSize: number; lineHeight: number };

/**
 * The one body style of each script. Every paragraph, list item, quotation and note in a book uses it, so only
 * chapter headings and sub-headings ever differ in size.
 */
export function bodyStyle(settings: ReaderSettings, arabic: boolean): BodyStyle {
  const justify = settings.alignment === "justify";
  const factor = lineHeightFactor(settings.lineSpacing);
  if (arabic) {
    return {
      fontFamily: fonts.arabic,
      fontSize: settings.arabicSize,
      // Generous, so vowel marks never touch the line above or below.
      lineHeight: Math.round(settings.arabicSize * factor),
      writingDirection: "rtl",
      // Android starts the last line of a justified paragraph at the side of the layout direction, so justified
      // Arabic must also be laid out right to left or that line ends up on the left.
      ...(justify ? { textAlign: "justify", direction: "rtl" } : { textAlign: "right" }),
    };
  }
  return {
    fontFamily: fonts.serif,
    fontSize: settings.translationSize,
    lineHeight: Math.round(settings.translationSize * (factor - 0.35)),
    writingDirection: "ltr",
    textAlign: justify ? "justify" : "left",
  };
}
