import { PixelRatio, Platform, type TextStyle } from "react-native";
import { wholePixelLine } from "../lib/paginate";
import { arabicLineHeightFactor, lineHeightFactor, type ReaderSettings } from "../lib/readerSettings";
import { fonts } from "../theme/type";

export type BodyStyle = TextStyle & { fontSize: number; lineHeight: number };

/** Every line height in the reader goes through this, so pages can break exactly between lines. */
export const lineOf = (height: number) => wholePixelLine(height, PixelRatio.get(), Platform.OS === "android");

/** See Segment.drop. */
export const arabicDrop = (fontSize: number) => PixelRatio.roundToNearestPixel(fontSize * 0.1);

/**
 * The one body style of each script. Every paragraph, list item, quotation and note in a book uses it, so only
 * chapter headings and sub-headings ever differ in size.
 */
export function bodyStyle(settings: ReaderSettings, arabic: boolean): BodyStyle {
  const justify = settings.alignment === "justify";
  if (arabic) {
    return {
      fontFamily: fonts.arabic,
      fontSize: settings.arabicSize,
      lineHeight: lineOf(settings.arabicSize * arabicLineHeightFactor(settings.lineSpacing)),
      includeFontPadding: false,
      writingDirection: "rtl",
      // Android starts the last line of a justified paragraph at the side of the layout direction, so justified
      // Arabic must also be laid out right to left or that line ends up on the left.
      ...(justify ? { textAlign: "justify", direction: "rtl" } : { textAlign: "right" }),
    };
  }
  return {
    fontFamily: fonts.serif,
    fontSize: settings.translationSize,
    lineHeight: lineOf(settings.translationSize * (lineHeightFactor(settings.lineSpacing) - 0.35)),
    includeFontPadding: false,
    writingDirection: "ltr",
    textAlign: justify ? "justify" : "left",
  };
}
