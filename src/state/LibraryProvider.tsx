import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { fetchCatalog, fetchFullContent, fetchMyLibrary, bundledCatalog } from "../api/mobileApi";
import type { BookContent, CatalogBook, LibraryEntry } from "../api/types";
import { listSavedBooks, removeSavedBooks, saveBook, type SavedBook } from "../storage/downloads";
import { getSavedCatalog, getSavedLibrary, saveCatalog, saveLibrary } from "../storage/localStore";
import { useAuth } from "./AppProviders";

/**
 * One copy of the catalogue, the reader's books and the downloads for the whole app. Everything is shown from the
 * device first and refreshed from the service behind it, so screens never open empty and work offline.
 */
type LibraryContextValue = {
  books: CatalogBook[];
  /** Nothing to show yet, on the very first start. */
  loading: boolean;
  refreshing: boolean;
  /** Set when the service could not be reached: the date of the catalogue on screen, or "bundled". */
  staleSince: string | null;
  refresh: () => Promise<void>;
  entries: LibraryEntry[];
  ownedIds: Set<string>;
  saved: SavedBook[];
  /** Ids of books with a copy on the device. */
  savedIds: Set<string>;
  downloading: Set<string>;
  /** Download every edition of a book. Resolves to false when nothing could be kept. */
  download: (book: CatalogBook) => Promise<boolean>;
  /** Keep a copy of text the reader has just loaded. */
  keep: (content: BookContent, paid: boolean) => Promise<void>;
  remove: (bookId: string | "all") => Promise<void>;
};

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const { account, ready, session } = useAuth();
  const accountId = account?.id;
  const [books, setBooks] = useState<CatalogBook[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [staleSince, setStaleSince] = useState<string | null>(null);
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [saved, setSaved] = useState<SavedBook[]>([]);
  const [downloading, setDownloading] = useState<Set<string>>(new Set());
  const request = useRef(0);

  const reloadSaved = useCallback(async () => setSaved(await listSavedBooks()), []);

  const refresh = useCallback(async () => {
    const turn = ++request.current;
    setRefreshing(true);
    const [catalog, library] = await Promise.all([fetchCatalog(), accountId ? fetchMyLibrary() : null]);
    if (turn !== request.current) return;
    if (catalog.source === "api") {
      setBooks(catalog.books);
      setStaleSince(null);
      // Ownership belongs to the account, not to the shared catalogue copy.
      void saveCatalog(catalog.books.map((b) => ({ ...b, owned: undefined })));
    } else {
      const local = await getSavedCatalog();
      if (turn !== request.current) return;
      setBooks(local?.books ?? catalog.books);
      setStaleSince(local?.savedAt ?? "bundled");
    }
    if (accountId && library?.signedIn && !library.error) {
      setEntries(library.entries);
      void saveLibrary(accountId, library.entries);
    }
    setRefreshing(false);
  }, [accountId]);

  // First paint from the device.
  useEffect(() => {
    void getSavedCatalog().then((local) => setBooks((current) => (current.length ? current : local?.books ?? bundledCatalog())));
  }, []);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    void (async () => {
      const local = accountId ? await getSavedLibrary(accountId) : null;
      if (active) setEntries(local ?? []);
      await reloadSaved();
      if (active) await refresh();
    })();
    return () => {
      active = false;
    };
    // A new access token means the service may now answer for this account.
  }, [ready, accountId, session?.access_token, refresh, reloadSaved]);

  const keep = useCallback(
    async (content: BookContent, paid: boolean) => {
      try {
        if (await saveBook(content, { paid, ownerId: accountId })) await reloadSaved();
      } catch {
        // No space left: the book still opens, it just is not kept.
      }
    },
    [accountId, reloadSaved],
  );

  const download = useCallback(
    async (book: CatalogBook) => {
      setDownloading((s) => new Set(s).add(book.id));
      let kept = 0;
      try {
        for (const edition of book.editions) {
          const result = await fetchFullContent(book.id, edition);
          if (result.ok && result.source === "api" && (await saveBook(result.content, { paid: book.paid, ownerId: accountId }))) kept++;
        }
      } catch {
        // Reported through the return value.
      }
      await reloadSaved();
      setDownloading((s) => {
        const next = new Set(s);
        next.delete(book.id);
        return next;
      });
      return kept > 0;
    },
    [accountId, reloadSaved],
  );

  const remove = useCallback(
    async (bookId: string | "all") => {
      await removeSavedBooks((b) => bookId === "all" || b.bookId === bookId);
      await reloadSaved();
    },
    [reloadSaved],
  );

  const value = useMemo<LibraryContextValue>(() => {
    const visible = saved.filter((b) => !b.ownerId || b.ownerId === accountId);
    return {
      books,
      loading: !books.length,
      refreshing,
      staleSince,
      refresh,
      entries,
      ownedIds: new Set([...entries.map((e) => e.bookId), ...(accountId ? books.filter((b) => b.owned).map((b) => b.id) : [])]),
      saved: visible,
      savedIds: new Set(visible.map((b) => b.bookId)),
      downloading,
      download,
      keep,
      remove,
    };
  }, [books, refreshing, staleSince, refresh, entries, saved, accountId, downloading, download, keep, remove]);

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used inside LibraryProvider");
  return ctx;
}
