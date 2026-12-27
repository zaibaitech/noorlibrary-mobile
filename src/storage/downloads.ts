import type { BookContent, Edition } from "../api/types";
import { isCompleteContent } from "../api/mobileApi";
import { readJson, writeJson } from "./localStore";
import { deleteBookFile, readBookFile, writeBookFile } from "./fileStore";

/**
 * Books kept on the device. The text is in files; this module owns the list of what is there.
 * A paid book belongs to the account that downloaded it and is removed when that account signs out.
 */
export type SavedBook = {
  bookId: string;
  edition: Edition;
  bytes: number;
  savedAt: string;
  contentVersion?: string;
  /** Set for paid books: the account that owns the copy. */
  ownerId?: string;
};

const KEY = "savedBooks";
const fileName = (bookId: string, edition: Edition) => encodeURIComponent(bookId) + "." + edition + ".json";
const same = (a: Pick<SavedBook, "bookId" | "edition">, b: Pick<SavedBook, "bookId" | "edition">) => a.bookId === b.bookId && a.edition === b.edition;

// Changes to the list run one at a time, so two downloads finishing together cannot drop each other's entry.
let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

export async function listSavedBooks(): Promise<SavedBook[]> {
  return (await readJson<SavedBook[]>(KEY)) ?? [];
}

/** Keep a book. Only complete, full-access text is kept; returns false for anything else. */
export function saveBook(content: BookContent, options: { paid: boolean; ownerId?: string }): Promise<boolean> {
  return exclusive(async () => {
    if (!isCompleteContent(content) || (options.paid && !options.ownerId)) return false;
    const bytes = await writeBookFile(fileName(content.bookId, content.edition), JSON.stringify(content));
    const entry: SavedBook = {
      bookId: content.bookId,
      edition: content.edition,
      bytes,
      savedAt: new Date().toISOString(),
      contentVersion: content.contentVersion,
      ownerId: options.paid ? options.ownerId : undefined,
    };
    await writeJson(KEY, [...(await listSavedBooks()).filter((b) => !same(b, entry)), entry]);
    return true;
  });
}

export async function loadSavedBook(bookId: string, edition: Edition, accountId?: string): Promise<{ content: BookContent; savedAt: string } | null> {
  const entry = (await listSavedBooks()).find((b) => same(b, { bookId, edition }));
  if (!entry || (entry.ownerId && entry.ownerId !== accountId)) return null;
  try {
    const raw = await readBookFile(fileName(bookId, edition));
    return raw ? { content: JSON.parse(raw) as BookContent, savedAt: entry.savedAt } : null;
  } catch {
    return null;
  }
}

export function removeSavedBooks(test: (book: SavedBook) => boolean): Promise<void> {
  return exclusive(async () => {
    const list = await listSavedBooks();
    for (const b of list.filter(test)) await deleteBookFile(fileName(b.bookId, b.edition));
    await writeJson(KEY, list.filter((b) => !test(b)));
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}
