/** Types shared by the Mobile API v1 client, the screens and the reader. */

export type Edition = "en" | "ar";

export type SubjectId = "foundations" | "purification" | "prayer" | "creed" | "manners" | "fiqh" | "self" | "quran" | "hadith" | "society";

export type CatalogBook = {
  id: string;
  title: string;
  titleAr?: string;
  subtitle?: string;
  author: string;
  authorAr?: string;
  /** Stable id for the author page; see src/lib/curation.ts. */
  authorId?: string;
  /** Number of sections, when known. */
  sections?: number;
  summary?: string;
  description?: string;
  descriptionAr?: string;
  /** Reader-facing language labels, e.g. ["Arabic", "English"]. */
  languages: string[];
  /** Editions the reader can open. */
  editions: Edition[];
  subjects: string[];
  paid: boolean;
  /** Present when the API knows the signed-in reader owns this book. */
  owned?: boolean;
  coverUrl?: string;
  /** Cover of the Arabic edition, when it has its own. */
  coverUrlAr?: string;
  readable: boolean;
  source?: "builtin" | "published";
  /** ISO date, when the API supplies it; used for "New books". */
  publishedAt?: string;
  featured?: boolean;
};

export type BookDetails = CatalogBook & {
  /** Chapter list for the details page, when the API supplies it. */
  chapters?: { id: string; title: string; titleAr?: string }[];
  hasSample?: boolean;
};

/** "full": the whole book. "sample": only the free preview (about the first 10%). */
export type ContentAccess = "full" | "sample";

export type Passage = {
  id: string;
  number?: number;
  /** Arabic text without vowel marks (Arabic books such as Akhdari and Risala). */
  arabic?: string;
  /** Arabic text with vowel marks (tashkeel). */
  arabicVowelled?: string;
  /** English translation of an Arabic passage. */
  translation?: string;
  /** Prose text: English books, and Arabic editions that store their Arabic in `text`. */
  text?: string;
  /** A sub-heading printed above this passage. */
  heading?: string;
  kind?: "item" | "table" | "signature" | string;
  rows?: string[][];
  notes?: string[];
  references?: { surah: string; ayah: string }[];
  page?: string;
};

export type ContentChapter = {
  id: string;
  order?: number;
  headingAr?: string;
  headingEn?: string;
  partEn?: string;
  partAr?: string;
  pdfOnly?: { firstPage: number; lastPage: number; note?: string; noteAr?: string };
  units: Passage[];
};

export type BookContent = {
  bookId: string;
  edition: Edition;
  /** Language of the main text of this edition. */
  language: Edition;
  hasTranslation: boolean;
  access: ContentAccess;
  owned?: boolean;
  contentVersion?: string;
  chapters: ContentChapter[];
  totalChapters?: number;
  /** Who made this edition. */
  source?: { translator?: string; editor?: string; edition?: string; printer?: string; isbn?: string; copyright?: string };
  /** True when this came from the bundled sample because the Mobile API is not reachable. */
  bundled?: boolean;
};

export type LibraryEntry = {
  bookId: string;
  title?: string;
  titleAr?: string;
  author?: string;
  coverUrl?: string;
  purchasedAt?: string;
};

export type DataSource = "api" | "fallback";
