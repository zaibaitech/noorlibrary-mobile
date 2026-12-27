/**
 * Search folding, matching the website's rules (src/lib/arabic.ts and src/lib/reading.ts in zaibaitech-library):
 * vowel marks, tatweel, alif/ya/hamza variants and ta marbuta do not count in Arabic; case, accents and
 * apostrophes (including ’ used for ʿayn and hamza) do not count in English.
 */

const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/g;

/** Fold Arabic for search. Display text is never folded. */
export function foldArabic(input: string): string {
  return input
    .replace(MARKS, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه");
}

/** Fold English for matching. */
export function foldEnglish(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘'ʿʾ`]/g, "")
    .replace(/[“”]/g, '"');
}

/** Fold any text (Arabic and English) for search. */
export function foldText(text: string): string {
  return foldEnglish(foldArabic(text)).replace(/\s+/g, " ").trim();
}

/** Remove Arabic vowel marks only (for "vowels off" display). */
export function stripVowels(text: string): string {
  return text.replace(MARKS, "");
}

export function hasArabic(text: string | undefined | null): boolean {
  return !!text && /[\u0600-\u06FF]/.test(text);
}

/** True when every word of the query occurs in the text, after folding. An empty query matches. */
export function matchesQuery(text: string, query: string): boolean {
  const needle = foldText(query);
  if (!needle) return true;
  const haystack = foldText(text);
  return needle.split(" ").every((word) => haystack.includes(word));
}

export type SearchablePassage = {
  unitId: string;
  chapterId: string;
  chapterTitle: string;
  /** All searchable text of the passage (Arabic, translation, prose, heading). */
  text: string;
};

export type SearchHit = SearchablePassage & { snippet: string };

/** Search passages inside a book. Returns hits in book order. */
export function searchPassages(passages: SearchablePassage[], query: string, limit = 100): SearchHit[] {
  const needle = foldText(query);
  if (!needle) return [];
  const words = needle.split(" ");
  const hits: SearchHit[] = [];
  for (const passage of passages) {
    const folded = foldText(passage.text);
    if (!words.every((word) => folded.includes(word))) continue;
    hits.push({ ...passage, snippet: snippetFor(passage.text, words[0]) });
    if (hits.length >= limit) break;
  }
  return hits;
}

/** A short excerpt around the first match. Folding can change string length, so fall back to the start. */
function snippetFor(text: string, word: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const idx = foldText(clean).indexOf(word);
  if (idx < 0 || clean.length <= 160) return clean.slice(0, 200);
  const start = Math.max(0, idx - 50);
  return (start > 0 ? "…" : "") + clean.slice(start, start + 170) + (start + 170 < clean.length ? "…" : "");
}
