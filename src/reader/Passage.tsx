import React, { memo, useRef } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent, type TextStyle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { BookContent, Edition } from "../api/types";
import type { RowMeasure, Segment } from "../lib/paginate";
import { chapterTitle, passageView, type ReaderRow } from "../lib/readerModel";
import { lineHeightFactor, type ReaderPalette, type ReaderSettings } from "../lib/readerSettings";
import { hasArabic, stripVowels } from "../lib/search";
import type { Highlight } from "../storage/localStore";
import { useSettings } from "../state/AppProviders";
import { fonts } from "../theme/type";
import { HIGHLIGHT_FILL } from "./types";

/** Space under each passage. */
const GAP = 16;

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
    /** lineHeight 0 marks a block that must not be split. */
    run: (index: number, lineHeight: number, keepWithNext = false) => (e: LayoutChangeEvent) => {
      const { y, height } = e.nativeEvent.layout;
      parts.current.segments.set(index, { y, height, lines: lineHeight ? Math.max(1, Math.round(height / lineHeight)) : 1, keepWithNext });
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
  const factor = lineHeightFactor(settings.lineSpacing);
  const small = Math.max(12, settings.translationSize - 3);

  type Run = { text: React.ReactNode; style: TextStyle & { lineHeight: number }; keep?: boolean } | { cells: string[]; head: boolean };
  const runs: Run[] = [];
  if (view.heading) {
    const arabic = hasArabic(view.heading);
    const size = arabic ? settings.arabicSize : settings.translationSize + 2;
    runs.push({
      text: view.heading,
      keep: true,
      style: { fontFamily: arabic ? fonts.arabicBold : fonts.serifBold, color: palette.text, fontSize: size, lineHeight: Math.round(size * (arabic ? 1.8 : 1.5)), textAlign: arabic ? "right" : "left", writingDirection: arabic ? "rtl" : "ltr", marginBottom: 4 },
    });
  }
  if (view.arabic) {
    runs.push({
      text: view.arabic,
      // Generous line height so vowel marks never touch the line above or below.
      style: { fontFamily: fonts.arabic, color: palette.text, fontSize: settings.arabicSize, lineHeight: Math.round(settings.arabicSize * factor), textAlign: "right", writingDirection: "rtl" },
    });
  }
  if (view.rows) {
    view.rows.forEach((cells, i) => runs.push({ cells, head: i === 0 }));
  } else if (view.english) {
    const size = settings.translationSize;
    runs.push({
      text: (
        <>
          {view.item ? "•  " : ""}
          {inline(view.english)}
        </>
      ),
      style: {
        fontFamily: fonts.serif,
        color: view.arabic ? palette.secondary : palette.text,
        fontSize: size,
        lineHeight: Math.round(size * (factor - 0.35)),
        marginTop: view.arabic ? 6 : 0,
        textAlign: view.signature ? "right" : "left",
        writingDirection: "ltr",
      },
    });
  }
  if (view.references?.length) {
    runs.push({ text: view.references.map((r) => `${r.surah} ${r.ayah}`).join(" · "), style: { color: palette.muted, fontSize: small, lineHeight: Math.round(small * 1.6), textAlign: "right", marginTop: 4 } });
  }
  for (const note of view.notes ?? []) {
    const arabic = hasArabic(note);
    const size = arabic ? small + 3 : small;
    runs.push({
      text: inline(note),
      style: { fontFamily: arabic ? fonts.arabic : fonts.serifItalic, color: palette.muted, fontSize: size, lineHeight: Math.round(size * (arabic ? 1.8 : 1.5)), marginTop: 4, textAlign: arabic ? "right" : "left", writingDirection: arabic ? "rtl" : "ltr" },
    });
  }

  const measure = useRowMeasure(runs.length, onMeasure);
  return (
    <View style={{ paddingBottom: GAP }} onLayout={measure.root}>
      {highlight || flash ? <View style={[styles.tint, { backgroundColor: flash ? HIGHLIGHT_FILL.gold : HIGHLIGHT_FILL[highlight!.color] }]} /> : null}
      {runs.map((run, i) =>
        "cells" in run ? (
          <View key={i} onLayout={measure.run(i, 0)} style={[styles.tableRow, { borderColor: palette.line, borderTopWidth: run.head ? 1 : 0, backgroundColor: run.head ? palette.highlight : "transparent" }]}>
            {run.cells.map((cell, j) => (
              <Text key={j} allowFontScaling={false} style={{ flex: 1, color: palette.text, fontSize: small + 1, lineHeight: Math.round(small * 1.6), padding: 8, fontFamily: run.head ? fonts.serifBold : fonts.serif }}>
                {cell}
              </Text>
            ))}
          </View>
        ) : (
          // The reader has its own text sizes, well beyond the system's, so system scaling is off here.
          <Text key={i} allowFontScaling={false} onLayout={measure.run(i, run.style.lineHeight, run.keep)} style={run.style}>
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
        <Text allowFontScaling={false} style={{ color: palette.muted, textAlign: "center", marginBottom: 8, ...(hasArabic(part) ? { fontFamily: fonts.arabic, fontSize: 17, lineHeight: 28 } : { fontFamily: fonts.serif, fontSize: 14, lineHeight: 20 }) }}>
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
            style={{ fontFamily: arabic ? fonts.arabicBold : fonts.serifBold, color: i > 0 ? palette.secondary : palette.text, fontSize: size, lineHeight: Math.round(size * (arabic ? 1.8 : 1.35)), textAlign: "center", writingDirection: arabic ? "rtl" : "ltr", marginTop: i > 0 ? 4 : 0 }}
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
