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

/* ------------------------------------------------------------------ reading data: places, bookmarks, highlights */

/**
 * Reading data is written here first and synced afterwards (src/sync). `updatedAt` decides which device wins;
 * `dirty` is false once the service has the record, and missing on records older than syncing.
 */
type Synced = {
  updatedAt?: string;
  /** Removed by the reader. Kept, hidden, so that the other devices remove it too. */
  deletedAt?: string;
  dirty?: boolean;
};

// Reads and writes of reading data take turns, so a sync finishing in the background cannot undo a tap.
let turn: Promise<unknown> = Promise.resolve();
export function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const run = turn.then(job, job);
  turn = run.catch(() => {});
  return run;
}

export type ReadingChange = "local" | "remote";
const listeners = new Set<(change: ReadingChange) => void>();
/** Hear about changes to reading data: made here ("local"), or brought in from another device ("remote"). */
export function onReadingChange(listener: (change: ReadingChange) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const announceReadingChange = (change: ReadingChange) => listeners.forEach((l) => l(change));

/** Now, or just after `previous` if another device's clock runs ahead: a new change must always win over the old. */
const laterThan = (previous: string | undefined) => new Date(Math.max(Date.now(), (Date.parse(previous ?? "") || 0) + 1)).toISOString();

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
  dirty?: boolean;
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
} & Synced;

export async function getProgress(bookId: string): Promise<ReadingProgress | null> {
  return readJson<ReadingProgress>("progress." + bookId);
}

export async function saveProgress(progress: Omit<ReadingProgress, "updatedAt" | "dirty">): Promise<void> {
  const key = "progress." + progress.bookId;
  await exclusive(async () => writeJson(key, { ...progress, updatedAt: laterThan((await readJson<ReadingProgress>(key))?.updatedAt), dirty: true }));
  announceReadingChange("local");
}

export async function getAllProgress(): Promise<Record<string, ReadingProgress>> {
  try {
    return Object.fromEntries(await readAll<ReadingProgress>("progress"));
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

const alive = <T extends Synced>(list: T[]) => list.filter((m) => !m.deletedAt);
const sameMark = (a: { unitId: string; edition: Edition }, b: { unitId: string; edition: Edition }) => a.unitId === b.unitId && a.edition === b.edition;

/** Change one mark in a stored list and return the visible ones. `change` gets the current mark, if there is one. */
function editMark<T extends Bookmark>(key: string, at: { unitId: string; edition: Edition }, change: (current: T | undefined, now: string) => T | undefined): Promise<T[]> {
  return exclusive(async () => {
    const list = (await readJson<T[]>(key)) ?? [];
    const index = list.findIndex((m) => sameMark(m, at));
    const now = laterThan(list[index]?.updatedAt);
    const current = index >= 0 && !list[index].deletedAt ? list[index] : undefined;
    const changed = change(current, now);
    if (!changed) return alive(list);
    const next = [...list];
    if (index >= 0) next.splice(index, 1, { ...changed, updatedAt: now, dirty: true });
    else next.push({ ...changed, updatedAt: now, dirty: true });
    await writeJson(key, next);
    return alive(next);
  }).then((visible) => {
    announceReadingChange("local");
    return visible;
  });
}

/** Put books read on another device on this device's shelf, at the time they were read there. */
export async function addOpenedBooks(books: OpenedBook[]): Promise<void> {
  if (!books.length) return;
  const ids = new Set(books.map((b) => b.bookId));
  const next = [...books, ...(await getOpenedBooks()).filter((b) => !ids.has(b.bookId))].sort((a, b) => Date.parse(b.lastOpenedAt) - Date.parse(a.lastOpenedAt));
  await writeJson("opened", next.slice(0, 200));
}

export async function getBookmarks(bookId: string): Promise<Bookmark[]> {
  return alive((await readJson<Bookmark[]>("bookmarks." + bookId)) ?? []);
}

export function toggleBookmark(bookId: string, bookmark: Pick<Bookmark, "unitId" | "chapterId" | "edition" | "label">): Promise<Bookmark[]> {
  return editMark<Bookmark>("bookmarks." + bookId, bookmark, (current, now) => (current ? { ...current, deletedAt: now } : { ...bookmark, createdAt: now }));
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
} & Synced;

export async function getHighlights(bookId: string): Promise<Highlight[]> {
  return alive((await readJson<Highlight[]>("highlights." + bookId)) ?? []);
}

export function saveHighlight(bookId: string, highlight: Pick<Highlight, "unitId" | "chapterId" | "edition" | "color" | "note" | "label">): Promise<Highlight[]> {
  return editMark<Highlight>("highlights." + bookId, highlight, (current, now) => ({ ...highlight, createdAt: current?.createdAt ?? now }));
}

export function removeHighlight(bookId: string, unitId: string, edition: Edition): Promise<Highlight[]> {
  return editMark<Highlight>("highlights." + bookId, { unitId, edition }, (current, now) => current && { ...current, deletedAt: now });
}

/** Everything stored under a kind of reading data, by book id. Includes removed marks. */
export async function readAll<T>(kind: "progress" | "bookmarks" | "highlights"): Promise<Map<string, T>> {
  const start = PREFIX + kind + ".";
  const out = new Map<string, T>();
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(start));
  for (const [key, value] of await AsyncStorage.multiGet(keys)) {
    try {
      if (value) out.set(key.slice(start.length), JSON.parse(value) as T);
    } catch {
      // skip corrupt entry
    }
  }
  return out;
}

/**
 * Reading data on the device belongs to the account that last synced it. When someone else signs in, the previous
 * reader's places and notes are put aside, never mixed in, and come back when that reader does.
 */
export function claimReadingData(accountId: string): Promise<void> {
  return exclusive(async () => {
    const owner = await readJson<string>("sync.owner");
    if (owner === accountId) return;
    if (owner) {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => /^noor\.mobile\.(progress\.|bookmarks\.|highlights\.|opened$)/.test(k));
      // Not through writeJson: if the copy cannot be stored, nothing may be removed.
      await AsyncStorage.setItem(PREFIX + "parked." + owner, JSON.stringify(await AsyncStorage.multiGet(keys)));
      await AsyncStorage.multiRemove(keys);
      const back = await readJson<[string, string][]>("parked." + accountId);
      if (back?.length) await AsyncStorage.multiSet(back);
      await AsyncStorage.removeItem(PREFIX + "parked." + accountId);
    }
    await writeJson("sync.cursors", null);
    await AsyncStorage.setItem(PREFIX + "sync.owner", JSON.stringify(accountId));
  });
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
