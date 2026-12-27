import type { BookContent, ContentChapter, Edition, Passage } from "../api/types";
import type { DisplayMode } from "./readerSettings";
import { hasArabic, stripVowels, type SearchablePassage } from "./search";

export type ReaderRow =
  | { kind: "chapter"; key: string; chapter: ContentChapter; index: number }
  | { kind: "passage"; key: string; chapter: ContentChapter; passage: Passage; unitIndex: number };

/** Flatten chapters into rows: a heading row per chapter, then its passages. */
export function buildRows(content: Pick<BookContent, "chapters">): ReaderRow[] {
  const rows: ReaderRow[] = [];
  let unitIndex = 0;
  content.chapters.forEach((chapter, index) => {
    rows.push({ kind: "chapter", key: "c:" + chapter.id, chapter, index });
    for (const passage of chapter.units) {
      rows.push({ kind: "passage", key: "u:" + passage.id, chapter, passage, unitIndex });
      unitIndex++;
    }
  });
  return rows;
}

export function countUnits(content: Pick<BookContent, "chapters">): number {
  return content.chapters.reduce((sum, c) => sum + c.units.length, 0);
}

export function chapterTitle(chapter: ContentChapter, language: Edition, preferArabicUi = false): string {
  if (language === "ar" || preferArabicUi) return chapter.headingAr || chapter.headingEn || chapter.id;
  return chapter.headingEn || chapter.headingAr || chapter.id;
}

export type PassageView = {
  heading?: string;
  arabic?: string;
  english?: string;
  rows?: string[][];
  notes?: string[];
  references?: { surah: string; ayah: string }[];
  item: boolean;
  signature: boolean;
};

/**
 * Work out what to show for one passage.
 * - Arabic books: `arabic` / `arabicVowelled` plus an optional `translation`.
 * - English books and Arabic editions: prose in `text` (Arabic editions store Arabic there).
 */
export function passageView(passage: Passage, language: Edition, options: { vowels: boolean; mode: DisplayMode }): PassageView {
  const arabicIsMain = !!passage.arabic || !!passage.arabicVowelled || (language === "ar" && hasArabic(passage.text));
  let arabic: string | undefined;
  let english: string | undefined;
  if (passage.arabic || passage.arabicVowelled) {
    arabic = options.vowels ? passage.arabicVowelled ?? passage.arabic : passage.arabic ?? (passage.arabicVowelled ? stripVowels(passage.arabicVowelled) : undefined);
    english = passage.translation;
  } else if (arabicIsMain) {
    arabic = options.vowels ? passage.text : passage.text ? stripVowels(passage.text) : undefined;
    english = passage.translation;
  } else {
    english = passage.text;
    arabic = passage.translation && hasArabic(passage.translation) ? passage.translation : undefined;
  }

  // Display mode only applies when both languages exist for the passage.
  if (arabic && english) {
    if (options.mode === "arabic") english = undefined;
    if (options.mode === "english") arabic = undefined;
  }

  return {
    heading: passage.heading,
    arabic,
    english,
    rows: passage.kind === "table" ? passage.rows : undefined,
    notes: passage.notes,
    references: passage.references,
    item: passage.kind === "item",
    signature: passage.kind === "signature",
  };
}

export function searchablePassages(content: Pick<BookContent, "chapters" | "language">, preferArabicUi = false): SearchablePassage[] {
  const out: SearchablePassage[] = [];
  for (const chapter of content.chapters) {
    const title = chapterTitle(chapter, content.language, preferArabicUi);
    for (const u of chapter.units) {
      const text = [u.heading, u.arabicVowelled ?? u.arabic, u.translation, u.text, ...(u.rows ?? []).flat()].filter(Boolean).join(" ");
      out.push({ unitId: u.id, chapterId: chapter.id, chapterTitle: title, text });
    }
  }
  return out;
}

/** Index of the row for a unit id, or -1. */
export function rowIndexForUnit(rows: ReaderRow[], unitId: string | undefined | null): number {
  if (!unitId) return -1;
  return rows.findIndex((r) => r.kind === "passage" && r.passage.id === unitId);
}

export function rowIndexForChapter(rows: ReaderRow[], chapterId: string): number {
  return rows.findIndex((r) => r.kind === "chapter" && r.chapter.id === chapterId);
}
