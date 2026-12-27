import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_READER_SETTINGS, sanitizeReaderSettings, type ReaderSettings } from "../lib/readerSettings";
import type { CatalogBook, Edition, LibraryEntry } from "../api/types";

/**
 * Local persistence (AsyncStorage works in Expo Go and EAS builds).
 * Keys are prefixed "noor.mobile." so they never clash with anything else.
 */
const PREFIX = "noor.mobile.";

export async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: reading still works, progress just isn't saved.
  }
}

export type ReadingProgress = {
  bookId: string;
  edition: Edition;
  unitId: string;
  chapterId: string;
  /** 0–100 */
  percent: number;
  /** How far into the passage the page started, 0–1. */
  fraction?: number;
  /** Progress through the free sample, not the whole book. */
  sample?: boolean;
  updatedAt: string;
};

export type OpenedBook = {
  bookId: string;
  edition: Edition;
  title: string;
  titleAr?: string;
  author?: string;
  coverUrl?: string;
  paid: boolean;
  lastOpenedAt: string;
};

export type Bookmark = {
  unitId: string;
  chapterId: string;
  edition: Edition;
  label: string;
  createdAt: string;
};

export async function getProgress(bookId: string): Promise<ReadingProgress | null> {
  return readJson<ReadingProgress>("progress." + bookId);
}

export async function saveProgress(progress: Omit<ReadingProgress, "updatedAt">): Promise<void> {
  await writeJson("progress." + progress.bookId, { ...progress, updatedAt: new Date().toISOString() });
}

export async function getAllProgress(): Promise<Record<string, ReadingProgress>> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX + "progress."));
    const pairs = await AsyncStorage.multiGet(keys);
    const out: Record<string, ReadingProgress> = {};
    for (const [key, value] of pairs) {
      if (!value) continue;
      try {
        out[key.slice((PREFIX + "progress.").length)] = JSON.parse(value) as ReadingProgress;
      } catch {
        // skip corrupt entry
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function getOpenedBooks(): Promise<OpenedBook[]> {
  return (await readJson<OpenedBook[]>("opened")) ?? [];
}

export async function markBookOpened(book: Omit<OpenedBook, "lastOpenedAt">): Promise<void> {
  const list = await getOpenedBooks();
  const next = [{ ...book, lastOpenedAt: new Date().toISOString() }, ...list.filter((b) => b.bookId !== book.bookId)].slice(0, 200);
  await writeJson("opened", next);
}

export async function getBookmarks(bookId: string): Promise<Bookmark[]> {
  return (await readJson<Bookmark[]>("bookmarks." + bookId)) ?? [];
}

export async function toggleBookmark(bookId: string, bookmark: Omit<Bookmark, "createdAt">): Promise<Bookmark[]> {
  const list = await getBookmarks(bookId);
  const exists = list.some((b) => b.unitId === bookmark.unitId && b.edition === bookmark.edition);
  const next = exists
    ? list.filter((b) => !(b.unitId === bookmark.unitId && b.edition === bookmark.edition))
    : [...list, { ...bookmark, createdAt: new Date().toISOString() }];
  await writeJson("bookmarks." + bookId, next);
  return next;
}

export async function removeBookmark(bookId: string, unitId: string, edition: Edition): Promise<Bookmark[]> {
  const next = (await getBookmarks(bookId)).filter((b) => !(b.unitId === unitId && b.edition === edition));
  await writeJson("bookmarks." + bookId, next);
  return next;
}

export async function getReaderSettings(): Promise<ReaderSettings> {
  const raw = await readJson<unknown>("readerSettings");
  return raw ? sanitizeReaderSettings(raw) : DEFAULT_READER_SETTINGS;
}

export async function saveReaderSettings(settings: ReaderSettings): Promise<void> {
  await writeJson("readerSettings", sanitizeReaderSettings(settings));
}

export type UiLanguage = "en" | "ar";

export async function getUiLanguage(): Promise<UiLanguage | null> {
  const raw = await readJson<unknown>("uiLanguage");
  return raw === "ar" || raw === "en" ? raw : null;
}

export async function saveUiLanguage(language: UiLanguage): Promise<void> {
  await writeJson("uiLanguage", language);
}

export type Appearance = "system" | "light" | "dark";

export async function getAppearance(): Promise<Appearance> {
  const raw = await readJson<unknown>("appearance");
  return raw === "light" || raw === "dark" ? raw : "system";
}

export async function saveAppearance(value: Appearance): Promise<void> {
  await writeJson("appearance", value);
}

export async function removeOpenedBook(bookId: string): Promise<void> {
  await writeJson("opened", (await getOpenedBooks()).filter((b) => b.bookId !== bookId));
}

/* ------------------------------------------------------------------ highlights and notes */

export const HIGHLIGHT_COLORS = ["gold", "green", "blue", "rose"] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];

/** A highlighted passage, optionally with the reader's note. */
export type Highlight = {
  unitId: string;
  chapterId: string;
  edition: Edition;
  color: HighlightColor;
  note?: string;
  label: string;
  createdAt: string;
};

export async function getHighlights(bookId: string): Promise<Highlight[]> {
  return (await readJson<Highlight[]>("highlights." + bookId)) ?? [];
}

export async function saveHighlight(bookId: string, highlight: Omit<Highlight, "createdAt">): Promise<Highlight[]> {
  const list = await getHighlights(bookId);
  const index = list.findIndex((h) => h.unitId === highlight.unitId && h.edition === highlight.edition);
  const next = [...list];
  if (index >= 0) next[index] = { ...highlight, createdAt: list[index].createdAt };
  else next.push({ ...highlight, createdAt: new Date().toISOString() });
  await writeJson("highlights." + bookId, next);
  return next;
}

export async function removeHighlight(bookId: string, unitId: string, edition: Edition): Promise<Highlight[]> {
  const next = (await getHighlights(bookId)).filter((h) => !(h.unitId === unitId && h.edition === edition));
  await writeJson("highlights." + bookId, next);
  return next;
}

/* ------------------------------------------------------------------ offline copies of account and catalogue */

/** The account last signed in on this device. It outlives an expired session, so bought books open offline. */
export type Account = { id: string; email: string | null };

export const getAccount = (): Promise<Account | null> => readJson<Account>("account");
export const saveAccount = (account: Account | null): Promise<void> => writeJson("account", account);

export type SavedCatalog = { books: CatalogBook[]; savedAt: string };

export const getSavedCatalog = (): Promise<SavedCatalog | null> => readJson<SavedCatalog>("catalog");
export const saveCatalog = (books: CatalogBook[]): Promise<void> => writeJson("catalog", { books, savedAt: new Date().toISOString() });

export const getSavedLibrary = (accountId: string): Promise<LibraryEntry[] | null> => readJson<LibraryEntry[]>("library." + accountId);
export const saveLibrary = (accountId: string, entries: LibraryEntry[] | null): Promise<void> => writeJson("library." + accountId, entries);
