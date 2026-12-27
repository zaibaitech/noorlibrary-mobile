import React, { memo, useRef } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { BookContent, Edition } from "../api/types";
import type { RowMeasure, Segment } from "../lib/paginate";
import { chapterTitle, mainlyArabic, passageView, type ReaderRow } from "../lib/readerModel";
import { type ReaderPalette, type ReaderSettings } from "../lib/readerSettings";
import { hasArabic, stripVowels } from "../lib/search";
import type { Highlight } from "../storage/localStore";
import { useSettings } from "../state/AppProviders";
import { fonts } from "../theme/type";
import { arabicDrop, bodyStyle, lineOf, type BodyStyle } from "./bodyStyle";
import { HIGHLIGHT_FILL } from "./types";

/** Space under each passage. */
const GAP = 16;
const CELL_PADDING = 8;

/**
 * Collects the layout of every run of text in a row and reports once all of them are known. Each run has a fixed
 * line height, so the number of lines follows from its height.
 */
function useRowMeasure(expected: number, onMeasure?: (m: RowMeasure) => void) {
  const parts = useRef({ height: -1, segments: new Map<number, Segment>(), done: false });
  if (!onMeasure) return { root: undefined, run: () => undefined };
  const check = () => {
    const p = parts.current;
    if (p.done || p.height < 0 || p.segments.size < expected) return;
    p.done = true;
    onMeasure({ height: p.height, segments: [...p.segments.values()] });
  };
  return {
    root: (e: LayoutChangeEvent) => {
      parts.current.height = e.nativeEvent.layout.height;
      check();
    },
    /** Without `lineHeight` it is a block that must not be split. */
    run: (index: number, { lineHeight, ...rest }: { lineHeight?: number } & Pick<Segment, "keepWithNext" | "drop" | "inner">) => (e: LayoutChangeEvent) => {
      const { y, height } = e.nativeEvent.layout;
      parts.current.segments.set(index, { y, height, lines: lineHeight ? Math.max(1, Math.round(height / lineHeight)) : 1, ...rest });
      check();
    },
  };
}

/** *emphasis* and **strong** as the website writes them. */
function inline(text: string): React.ReactNode {
  if (!text.includes("*")) return text;
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((part, i) => {
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return <Text key={i} style={{ fontFamily: fonts.serifBold }}>{part.slice(2, -2)}</Text>;
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) return <Text key={i} style={{ fontFamily: fonts.serifItalic }}>{part.slice(1, -1)}</Text>;
    return part;
  });
}

export const PassageContent = memo(function PassageContent({
  row,
  language,
  settings,
  palette,
  highlight,
  bookmarked,
  flash,
  onMeasure,
}: {
  row: Extract<ReaderRow, { kind: "passage" }>;
  language: Edition;
  settings: ReaderSettings;
  palette: ReaderPalette;
  highlight?: Highlight;
  bookmarked?: boolean;
  flash?: boolean;
  onMeasure?: (m: RowMeasure) => void;
}) {
  const view = passageView(row.passage, language, { vowels: settings.vowels, mode: settings.mode });
  const latin = bodyStyle(settings, false);
  const arabic = bodyStyle(settings, true);

  type Run = { text: React.ReactNode; style: BodyStyle; keep?: boolean } | { cells: string[]; head: boolean };
  const runs: Run[] = [];
  if (view.heading) {
    const isArabic = hasArabic(view.heading);
    const size = isArabic ? settings.arabicSize + 2 : settings.translationSize + 2;
    runs.push({
      text: view.heading.replace(/\*/g, ""),
      keep: true,
      style: { fontFamily: isArabic ? fonts.arabicBold : fonts.serifBold, color: palette.text, fontSize: size, lineHeight: lineOf(size * (isArabic ? 2.1 : 1.5)), includeFontPadding: false, textAlign: isArabic ? "right" : "left", writingDirection: isArabic ? "rtl" : "ltr", marginBottom: 4 },
    });
  }
  if (view.lead) runs.push({ text: inline(view.lead), style: { ...(mainlyArabic(view.lead) ? arabic : latin), color: palette.text } });
  if (view.arabic) runs.push({ text: view.arabic, style: { ...arabic, color: palette.text } });
  if (view.rows) {
    view.rows.forEach((cells, i) => runs.push({ cells, head: i === 0 }));
  } else if (view.english) {
    runs.push({
      text: (
        <>
          {view.item ? "•  " : ""}
          {inline(view.english)}
        </>
      ),
      style: { ...latin, color: view.arabic ? palette.secondary : palette.text, marginTop: view.arabic ? 6 : 0, ...(view.signature ? { textAlign: "right" } : null) },
    });
  }
  if (view.references?.length) {
    runs.push({ text: view.references.map((r) => `${r.surah} ${r.ayah}`).join(" · "), style: { ...latin, color: palette.muted, textAlign: "right", marginTop: 4 } });
  }
  for (const note of view.notes ?? []) {
    runs.push({ text: inline(note), style: { ...(mainlyArabic(note) ? arabic : { ...latin, fontFamily: fonts.serifItalic }), color: palette.muted, marginTop: 4 } });
  }

  const measure = useRowMeasure(runs.length, onMeasure);
  return (
    <View style={{ paddingBottom: GAP }} onLayout={measure.root}>
      {highlight || flash ? <View style={[styles.tint, { backgroundColor: flash ? HIGHLIGHT_FILL.gold : HIGHLIGHT_FILL[highlight!.color] }]} /> : null}
      {runs.map((run, i) =>
        "cells" in run ? (
          <View key={i} onLayout={measure.run(i, { inner: { top: CELL_PADDING, lineHeight: latin.lineHeight } })} style={[styles.tableRow, { borderColor: palette.line, borderTopWidth: run.head ? 1 : 0, backgroundColor: run.head ? palette.highlight : "transparent" }]}>
            {run.cells.map((cell, j) => (
              <Text key={j} allowFontScaling={false} style={{ flex: 1, color: palette.text, fontSize: latin.fontSize, lineHeight: latin.lineHeight, includeFontPadding: false, padding: CELL_PADDING, fontFamily: run.head ? fonts.serifBold : fonts.serif }}>
                {cell}
              </Text>
            ))}
          </View>
        ) : (
          // The reader has its own text sizes, well beyond the system's, so system scaling is off here.
          <Text key={i} allowFontScaling={false} android_hyphenationFrequency="normal" onLayout={measure.run(i, { lineHeight: run.style.lineHeight, keepWithNext: run.keep, drop: run.style.writingDirection === "rtl" ? arabicDrop(run.style.fontSize) : 0 })} style={run.style}>
            {run.text}
          </Text>
        ),
      )}
      {bookmarked || highlight?.note ? (
        <View style={styles.marks} pointerEvents="none">
          {bookmarked ? <Ionicons name="bookmark" size={14} color={palette.accent} /> : null}
          {highlight?.note ? <Ionicons name="document-text" size={14} color={palette.accent} /> : null}
        </View>
      ) : null}
    </View>
  );
});

function normalizeHeading(value: string | undefined | null) {
  return stripVowels(value ?? "")
    .replace(/\s+/g, " ")
    .replace(/[.:：،,;؛]+$/g, "")
    .trim()
    .toLowerCase();
}

export const ChapterHeading = memo(function ChapterHeading({
  row,
  content,
  settings,
  palette,
  arabicUi,
  divider,
  onMeasure,
}: {
  row: Extract<ReaderRow, { kind: "chapter" }>;
  content: BookContent;
  settings: ReaderSettings;
  palette: ReaderPalette;
  arabicUi: boolean;
  /** Ornament between chapters, in the scrolling reader. */
  divider?: boolean;
  onMeasure?: (m: RowMeasure) => void;
}) {
  const { t } = useSettings();
  const { chapter, index } = row;
  const showArabic = content.language === "ar" && settings.mode !== "english" && !!chapter.headingAr;
  const showEnglish = !!chapter.headingEn && (content.language !== "ar" || settings.mode !== "arabic" || !chapter.headingAr);
  const headings = [showArabic ? (settings.vowels ? chapter.headingAr : stripVowels(chapter.headingAr ?? "")) : undefined, showEnglish ? chapter.headingEn : undefined].filter((h): h is string => !!h);
  if (!headings.length) headings.push(chapterTitle(chapter, content.language, arabicUi));

  // Some books store the same string as part and as heading; print it once.
  const part = content.language === "ar" && chapter.partAr ? chapter.partAr : chapter.partEn || chapter.partAr;
  const repeats = [...headings, chapter.headingEn, chapter.headingAr].some((h) => normalizeHeading(h) === normalizeHeading(part));
  const pdfNote = chapter.pdfOnly ? (arabicUi ? chapter.pdfOnly.noteAr : chapter.pdfOnly.note) ?? t("pdfOnly") : undefined;
  const measure = useRowMeasure(0, onMeasure);

  return (
    <View style={{ paddingTop: divider && index > 0 ? 20 : 12, paddingBottom: 26 }} onLayout={measure.root}>
      {divider && index > 0 ? (
        <View style={styles.divider} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.dividerLine, { backgroundColor: palette.line }]} />
          <View style={[styles.diamond, { backgroundColor: palette.muted }]} />
          <View style={[styles.dividerLine, { backgroundColor: palette.line }]} />
        </View>
      ) : null}
      {part && !repeats ? (
        <Text allowFontScaling={false} style={{ color: palette.muted, textAlign: "center", marginBottom: 8, ...(hasArabic(part) ? { fontFamily: fonts.arabic, fontSize: 17, lineHeight: lineOf(32) } : { fontFamily: fonts.serif, fontSize: 14, lineHeight: lineOf(20) }) }}>
          {part}
        </Text>
      ) : null}
      {headings.map((heading, i) => {
        const arabic = hasArabic(heading);
        const size = arabic ? settings.arabicSize + 4 : settings.translationSize + (i > 0 ? 2 : 7);
        return (
          <Text
            key={i}
            allowFontScaling={false}
            accessibilityRole="header"
            style={{ fontFamily: arabic ? fonts.arabicBold : fonts.serifBold, color: i > 0 ? palette.secondary : palette.text, fontSize: size, lineHeight: lineOf(size * (arabic ? 1.8 : 1.35)), includeFontPadding: false, textAlign: "center", writingDirection: arabic ? "rtl" : "ltr", marginTop: i > 0 ? 4 : 0 }}
          >
            {heading}
          </Text>
        );
      })}
      <View style={[styles.underline, { backgroundColor: palette.accent }]} />
      {pdfNote ? (
        <Text allowFontScaling={false} style={{ color: palette.muted, fontSize: 15, lineHeight: 23, textAlign: "center", marginTop: 22 }}>
          {pdfNote}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  tint: { position: "absolute", top: -2, bottom: GAP - 6, left: -8, right: -8, borderRadius: 6 },
  marks: { position: "absolute", top: 6, right: -20, gap: 4 },
  tableRow: { flexDirection: "row", borderWidth: 1, borderTopWidth: 0 },
  divider: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, marginBottom: 40 },
  dividerLine: { height: StyleSheet.hairlineWidth, width: 56 },
  diamond: { width: 6, height: 6, transform: [{ rotate: "45deg" }] },
  underline: { alignSelf: "center", width: 36, height: 2, borderRadius: 1, marginTop: 16, opacity: 0.6 },
});
