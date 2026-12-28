import type { CatalogBook, Edition, Passage } from "../api/types";
import { SUBJECT_LABELS } from "../i18n/strings";
import { passageView } from "./readerModel";

/** Shapes a card can be shared in, in the pixels of the finished image. */
export type CardFormat = "story" | "square";
export const CARD_SIZE: Record<CardFormat, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
};

/** Longest text that stays readable on a card. */
const PART_LENGTH = 320;

/** The passage in each language it can be quoted in, without the reader's display mode hiding one. */
export function quoteVersions(passage: Passage, language: Edition, vowels: boolean): { edition: Edition; text: string }[] {
  const view = passageView(passage, language, { vowels, mode: "both" });
  if (view.rows) return [];
  const clean = (text: string | undefined) => (text ?? "").replace(/\*/g, "").replace(/\s+/g, " ").trim();
  return [
    { edition: "ar" as const, text: clean(view.arabic) },
    { edition: "en" as const, text: clean(view.english) },
  ].filter((v) => v.text);
}

/** Split into sentences. Initials and short abbreviations such as "d. 505" or "b." do not end one. */
function sentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (const match of text.matchAll(/[.!?؟۔…]["”’»)\]]*\s+/g)) {
    const end = match.index + match[0].length;
    if (match[0][0] === "." && /(^|[\s(])[\p{L}]{1,2}$/u.test(text.slice(start, match.index))) continue;
    out.push(text.slice(start, end));
    start = end;
  }
  out.push(text.slice(start));
  return out.filter((s) => s.trim());
}

/**
 * A long passage as a series of card-sized parts. Nothing is dropped: parts end with a sentence, and where a single
 * sentence is too long, an ellipsis on both sides shows that it goes on.
 */
export function quoteParts(text: string, max = PART_LENGTH): string[] {
  if (length(text) <= max) return [text];
  const parts: string[] = [];
  let part = "";
  const flush = () => {
    if (part.trim()) parts.push(part.trim());
    part = "";
  };
  for (const sentence of sentences(text)) {
    if (length(part + sentence) > max) flush();
    if (length(sentence) <= max) {
      part += sentence;
      continue;
    }
    for (const word of sentence.trim().split(" ")) {
      if (length(`${part} ${word}`) > max - 2) {
        const open = part;
        part = "";
        parts.push(`${open}…`);
        part = "…";
      }
      part += part && part !== "…" ? ` ${word}` : word;
    }
    part += " ";
  }
  flush();
  return parts;
}

const MARKS = /\p{M}/gu;
/** Letters that take up width: vowel marks sit above and below. */
export const length = (text: string) => text.replace(MARKS, "").length;

/** One short line about the book for its poster: its subject, else its subtitle, else its languages. */
export function posterTagline(book: Pick<CatalogBook, "subjects" | "subtitle" | "languages">, arabic: boolean): string {
  const subject = book.subjects.map((s) => SUBJECT_LABELS[s]).find(Boolean);
  if (subject) return arabic ? subject.ar : subject.en;
  if (!arabic && book.subtitle && book.subtitle.length <= 44) return book.subtitle;
  const names: Record<string, string> = { Arabic: "العربية", English: "الإنجليزية" };
  return book.languages.map((l) => (arabic ? names[l] ?? l : l)).join(" · ");
}
