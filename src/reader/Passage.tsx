import React, { memo, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent, type TextLayoutEventData, type NativeSyntheticEvent } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { BookContent, Edition } from "../api/types";
import { linesFrom, visibleChars, type LineLayout, type RowMeasure, type Segment } from "../lib/paginate";
import { chapterTitle, mainlyArabic, passageView, type ReaderRow } from "../lib/readerModel";
import { type ReaderPalette, type ReaderSettings } from "../lib/readerSettings";
import { hasArabic, stripVowels } from "../lib/search";
import type { Highlight } from "../storage/localStore";
import { useSettings } from "../state/AppProviders";
import { fonts } from "../theme/type";
import { bodyStyle, lineOf, type BodyStyle } from "./bodyStyle";
import { webLines } from "./textLines";
import { HIGHLIGHT_FILL } from "./types";

/** Space under each passage. */
const GAP = 16;
const CELL_PADDING = 8;

/**
 * Text that takes its place in the layout but is not drawn. Not "transparent": React Native on Android reads a colour
 * of exactly zero as "no colour" and would draw the text in the colour of its paragraph.
 */
const HIDDEN = "#01010100";
/** Lines are reported with the layout; should they ever not be, the page is broken without them. */
const LINES_WAIT_MS = 1500;

/** Collects the layout of every run of text in a row, line by line, and reports once all of it is known. */
function useRowMeasure(expected: number, onMeasure?: (m: RowMeasure) => void) {
  const parts = useRef({ height: -1, segments: new Map<number, Segment>(), lines: new Map<number, LineLayout[]>(), texts: new Map<number, number>(), done: false });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const check = (late = false) => {
    const p = parts.current;
    if (!onMeasure || p.done || p.height < 0 || p.segments.size < expected) return;
    if (!late && p.lines.size < p.texts.size) {
      timer.current ??= setTimeout(() => check(true), LINES_WAIT_MS);
      return;
    }
    p.done = true;
    if (timer.current) clearTimeout(timer.current);
    const segments = [...p.segments.entries()].sort(([a], [b]) => a - b).map(([i, s]) => ({ ...s, ...linesFrom(p.lines.get(i) ?? [], p.texts.get(i) ?? -1) }));
    onMeasure({ height: p.height, segments });
  };
  if (!onMeasure) return { root: undefined, block: () => undefined, text: () => undefined };
  return {
    root: (e: LayoutChangeEvent) => {
      parts.current.height = e.nativeEvent.layout.height;
      check();
    },
    /** A block that must not be split. */
    block: (index: number, inner: Segment["inner"]) => (e: LayoutChangeEvent) => {
      const { y, height } = e.nativeEvent.layout;
      parts.current.segments.set(index, { y, height, lines: 1, inner });
      check();
    },
    text: (index: number, length: number, lineHeight: number, keepWithNext?: boolean) => {
      parts.current.texts.set(index, length);
      return {
        onLayout: (e: LayoutChangeEvent) => {
          const { y, height } = e.nativeEvent.layout;
          parts.current.segments.set(index, { y, height, lines: Math.max(1, Math.round(height / lineHeight)), keepWithNext });
          const lines = webLines(e, lineHeight);
          if (lines) parts.current.lines.set(index, lines);
          check();
        },
        onTextLayout: (e: NativeSyntheticEvent<TextLayoutEventData>) => {
          parts.current.lines.set(index, e.nativeEvent.lines);
          check();
        },
      };
    },
  };
}

type Part = { text: string; font?: string };

/** *emphasis* and **strong** as the website writes them. */
function inline(text: string): Part[] {
  if (!text.includes("*")) return [{ text }];
  return text
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/)
    .filter(Boolean)
    .map((part) => {
      if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return { text: part.slice(2, -2), font: fonts.serifBold };
      if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) return { text: part.slice(1, -1), font: fonts.serifItalic };
      return { text: part };
    });
}

/** A paragraph of which only the characters `shown` are drawn. The rest still takes part in the layout. */
function drawParts(parts: Part[], shown: [number, number] | null): React.ReactNode {
  let at = 0;
  return parts.map((part, i) => {
    const start = at;
    at += part.text.length;
    const font = part.font ? { fontFamily: part.font } : undefined;
    if (!shown) return font ? <Text key={i} style={font}>{part.text}</Text> : part.text;
    const from = Math.max(0, Math.min(part.text.length, shown[0] - start));
    const to = Math.max(from, Math.min(part.text.length, shown[1] - start));
    return [part.text.slice(0, from), part.text.slice(from, to), part.text.slice(to)].map((text, k) =>
      !text ? null : k === 1 && !font ? (
        text
      ) : (
        <Text key={`${i}.${k}`} style={[font, k === 1 ? null : { color: HIDDEN }]}>
          {text}
        </Text>
      ),
    );
  });
}

/** One paragraph, on the page that shows the part of its passage from `from` to `to`. */
function PageText({ parts, segment, slice, style, onMoved }: { onMoved?: () => void; parts: Part[]; segment?: Segment; slice?: PassageSlice; style: BodyStyle }) {
  const [moved, setMoved] = useState(false);
  const shown = segment && slice ? visibleChars(segment, slice.from, slice.to) : null;
  // Drawn whole and cut at its measured lines if hiding a part ever moved a line break.
  const cut = moved ? null : shown;
  const none = shown !== null && shown[0] === shown[1];
  return (
    <Text
      allowFontScaling={false}
      android_hyphenationFrequency="normal"
      onTextLayout={
        cut && !none
          ? (e) => {
              const now = linesFrom(e.nativeEvent.lines, parts.reduce((n, p) => n + p.text.length, 0));
              if (now && now.chars!.join() !== segment!.chars!.join()) {
                setMoved(true);
                onMoved?.();
              }
            }
          : undefined
      }
      style={none ? [style, { color: HIDDEN }] : style}
    >
      {drawParts(parts, none ? null : cut)}
    </Text>
  );
}

/** The part of a passage a page shows, with the measurement it was decided on. */
export type PassageSlice = { from: number; to: number; measure: RowMeasure };

export const PassageContent = memo(function PassageContent({
  row,
  language,
  settings,
  palette,
  highlight,
  bookmarked,
  flash,
  from,
  to,
  measured,
  onMoved,
  onMeasure,
}: {
  row: Extract<ReaderRow, { kind: "passage" }>;
  language: Edition;
  settings: ReaderSettings;
  palette: ReaderPalette;
  highlight?: Highlight;
  bookmarked?: boolean;
  flash?: boolean;
  /** On a page: the part of the passage it shows. */
  from?: number;
  to?: number;
  measured?: RowMeasure;
  /** The part could not be drawn on its own: the page must cut exactly at its edges. */
  onMoved?: () => void;
  onMeasure?: (m: RowMeasure) => void;
}) {
  const view = passageView(row.passage, language, { vowels: settings.vowels, mode: settings.mode });
  const latin = bodyStyle(settings, false);
  const arabic = bodyStyle(settings, true);

  type Run = { parts: Part[]; style: BodyStyle; keep?: boolean } | { cells: string[]; head: boolean };
  const runs: Run[] = [];
  if (view.heading) {
    const isArabic = hasArabic(view.heading);
    const size = isArabic ? settings.arabicSize + 2 : settings.translationSize + 2;
    runs.push({
      parts: [{ text: view.heading.replace(/\*/g, "") }],
      keep: true,
      style: { fontFamily: isArabic ? fonts.arabicBold : fonts.serifBold, color: palette.text, fontSize: size, lineHeight: lineOf(size * (isArabic ? 2.1 : 1.5)), includeFontPadding: false, textAlign: isArabic ? "right" : "left", writingDirection: isArabic ? "rtl" : "ltr", marginBottom: 4 },
    });
  }
  if (view.lead) runs.push({ parts: inline(view.lead), style: { ...(mainlyArabic(view.lead) ? arabic : latin), color: palette.text } });
  if (view.arabic) runs.push({ parts: [{ text: view.arabic }], style: { ...arabic, color: palette.text } });
  if (view.rows) {
    view.rows.forEach((cells, i) => runs.push({ cells, head: i === 0 }));
  } else if (view.english) {
    runs.push({
      parts: [...(view.item ? [{ text: "•  " }] : []), ...inline(view.english)],
      style: { ...latin, color: view.arabic ? palette.secondary : palette.text, marginTop: view.arabic ? 6 : 0, ...(view.signature ? { textAlign: "right" } : null) },
    });
  }
  if (view.references?.length) {
    runs.push({ parts: [{ text: view.references.map((r) => `${r.surah} ${r.ayah}`).join(" · ") }], style: { ...latin, color: palette.muted, textAlign: "right", marginTop: 4 } });
  }
  for (const note of view.notes ?? []) {
    runs.push({ parts: inline(note), style: { ...(mainlyArabic(note) ? arabic : { ...latin, fontFamily: fonts.serifItalic }), color: palette.muted, marginTop: 4 } });
  }

  const slice = measured && from !== undefined && to !== undefined && (from > 0 || to < measured.height) ? { from, to, measure: measured } : undefined;
  const segmentOf = (i: number) => (slice && slice.measure.segments.length === runs.length ? slice.measure.segments[i] : undefined);
  // Part of a passage reports its height only, to notice a layout that changed after it was measured.
  const measure = useRowMeasure(slice ? 0 : runs.length, onMeasure);
  return (
    <View style={{ paddingBottom: GAP }} onLayout={measure.root}>
      {highlight || flash ? <View style={[styles.tint, slice && { top: Math.max(-2, slice.from || -2), bottom: Math.max(GAP - 6, slice.measure.height - slice.to) }, { backgroundColor: flash ? HIGHLIGHT_FILL.gold : HIGHLIGHT_FILL[highlight!.color] }]} /> : null}
      {runs.map((run, i) =>
        "cells" in run ? (
          <View key={i} onLayout={measure.block(i, { top: CELL_PADDING, lineHeight: latin.lineHeight })} style={[styles.tableRow, { opacity: isOutside(segmentOf(i), slice) ? 0 : 1, borderColor: palette.line, borderTopWidth: run.head ? 1 : 0, backgroundColor: run.head ? palette.highlight : "transparent" }]}>
            {run.cells.map((cell, j) => (
              <Text key={j} allowFontScaling={false} style={{ flex: 1, color: palette.text, fontSize: latin.fontSize, lineHeight: latin.lineHeight, includeFontPadding: false, padding: CELL_PADDING, fontFamily: run.head ? fonts.serifBold : fonts.serif }}>
                {cell}
              </Text>
            ))}
          </View>
        ) : onMeasure && !slice ? (
          // The reader has its own text sizes, well beyond the system's, so system scaling is off here.
          <Text key={i} allowFontScaling={false} android_hyphenationFrequency="normal" {...measure.text(i, run.parts.reduce((n, p) => n + p.text.length, 0), run.style.lineHeight, run.keep)} style={run.style}>
            {drawParts(run.parts, null)}
          </Text>
        ) : (
          <PageText key={i} parts={run.parts} segment={segmentOf(i)} slice={slice} style={run.style} onMoved={onMoved} />
        ),
      )}
      {(bookmarked || highlight?.note) && !slice?.from ? (
        <View style={styles.marks} pointerEvents="none">
          {bookmarked ? <Ionicons name="bookmark" size={14} color={palette.accent} /> : null}
          {highlight?.note ? <Ionicons name="document-text" size={14} color={palette.accent} /> : null}
        </View>
      ) : null}
    </View>
  );
});

const isOutside = (s: Segment | undefined, slice: PassageSlice | undefined) => !!s && !!slice && (s.y >= slice.to - 0.05 || s.y + s.height <= slice.from + 0.05);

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
