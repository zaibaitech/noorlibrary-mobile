import type { CatalogBook, ContentAccess } from "../api/types";

export type BookAction = "read" | "sample" | "unavailable";

export type BookAccessState = {
  /** The main button on the book page. */
  primary: BookAction;
  /** Show the secondary "Read sample" button. */
  showSample: boolean;
  /** Show the reader-app notice (paid book the reader does not own). */
  showReaderNotice: boolean;
  /** The reader may open the whole book. */
  fullAccess: boolean;
  owned: boolean;
};

/**
 * Decide what the book page offers. The server is the authority on ownership: `owned` comes from the API
 * (book details or /me/library) and `contentAccess` from the content endpoint when it has been loaded.
 * The app never unlocks a paid book by itself.
 */
export function bookAccessState(
  book: Pick<CatalogBook, "paid" | "owned" | "readable">,
  options: { ownedIds?: Iterable<string>; bookId?: string; contentAccess?: ContentAccess | null; signedIn?: boolean } = {},
): BookAccessState {
  if (book.readable === false) {
    return { primary: "unavailable", showSample: false, showReaderNotice: false, fullAccess: false, owned: false };
  }
  const ownedSet = options.ownedIds ? new Set(options.ownedIds) : null;
  const owned =
    book.owned === true ||
    (!!ownedSet && !!options.bookId && ownedSet.has(options.bookId)) ||
    (book.paid && options.contentAccess === "full" && options.signedIn === true);

  if (!book.paid || owned) {
    return { primary: "read", showSample: false, showReaderNotice: false, fullAccess: true, owned };
  }
  return { primary: "sample", showSample: true, showReaderNotice: true, fullAccess: false, owned: false };
}

/** Label for a content access level shown in the reader. */
export function isSampleOnly(access: ContentAccess | undefined | null): boolean {
  return access === "sample";
}

/** Percent (0–100) of the book read, from a passage index. */
export function percentRead(index: number, total: number): number {
  if (total <= 0) return 0;
  const pct = Math.round(((index + 1) / total) * 100);
  return Math.max(0, Math.min(100, pct));
}
