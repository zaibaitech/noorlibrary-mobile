import type { CatalogBook, LibraryEntry } from "../api/types";
import type { OpenedBook, ReadingProgress } from "../storage/localStore";

/** One book on the reader's own shelf. Owned, downloaded and in progress are states of it, not separate lists. */
export type ShelfBook = {
  book: CatalogBook;
  owned: boolean;
  saved: boolean;
  percent?: number;
  finished: boolean;
  /** For ordering: last opened, else bought. */
  date: string;
};

export type ShelfFilter = "all" | "downloaded" | "reading" | "finished";

export function buildShelf(input: {
  books: CatalogBook[];
  entries: LibraryEntry[];
  opened: OpenedBook[];
  progress: Record<string, ReadingProgress>;
  savedIds: Set<string>;
}): ShelfBook[] {
  const catalog = new Map(input.books.map((b) => [b.id, b]));
  const opened = new Map(input.opened.map((o) => [o.bookId, o]));
  const entries = new Map(input.entries.map((e) => [e.bookId, e]));
  const ids = new Set([...opened.keys(), ...entries.keys(), ...input.savedIds]);

  const shelf: ShelfBook[] = [];
  for (const id of ids) {
    const seen = opened.get(id);
    const entry = entries.get(id);
    const known = seen ?? entry;
    // A bought book may have left the public catalogue; it still belongs on the shelf.
    const book: CatalogBook | undefined =
      catalog.get(id) ??
      (known && {
        id,
        title: known.title ?? id,
        titleAr: known.titleAr,
        author: known.author ?? "",
        coverUrl: known.coverUrl,
        languages: [],
        editions: [seen?.edition ?? "en"],
        subjects: [],
        paid: seen?.paid ?? true,
        readable: true,
      });
    if (!book) continue;
    const place = input.progress[id];
    shelf.push({
      book,
      owned: !!entry,
      saved: input.savedIds.has(id),
      percent: place?.percent,
      finished: !!place && !place.sample && place.percent >= 99,
      date: seen?.lastOpenedAt ?? entry?.purchasedAt ?? "",
    });
  }
  return shelf.sort((a, b) => b.date.localeCompare(a.date));
}

export function filterShelf(shelf: ShelfBook[], filter: ShelfFilter): ShelfBook[] {
  if (filter === "downloaded") return shelf.filter((s) => s.saved);
  if (filter === "reading") return shelf.filter((s) => s.percent !== undefined && !s.finished);
  if (filter === "finished") return shelf.filter((s) => s.finished);
  return shelf;
}
