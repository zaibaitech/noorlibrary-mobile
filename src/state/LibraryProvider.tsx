import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { BUNDLED_CATALOG_DATE, bundledCatalog, fetchCatalog, fetchFullContent, fetchMyLibrary } from "../api/mobileApi";
import type { BookContent, CatalogBook, LibraryEntry } from "../api/types";
import { listSavedBooks, removeSavedBooks, saveBook, type SavedBook } from "../storage/downloads";
import { getSavedCatalog, getSavedLibrary, saveCatalog, saveLibrary, type SavedCatalog } from "../storage/localStore";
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
  /** Set when the service could not be reached: the date of the catalogue on screen. */
  staleSince: string | null;
  refresh: () => Promise<void>;
  /** Ask the service again which books are on the account. Resolves to their ids, or to why it could not be asked. */
  refreshLibrary: () => Promise<Set<string> | "signed-out" | "unreachable">;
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

/** Coming back to the app after this long looks for new books again. */
const REFRESH_AFTER_MS = 10 * 60 * 1000;

/** The newest catalogue on the device: the last one fetched, or the one inside a more recent app update. */
async function localCatalog(): Promise<SavedCatalog> {
  const saved = await getSavedCatalog();
  return saved?.books.length && saved.savedAt >= BUNDLED_CATALOG_DATE ? saved : { books: bundledCatalog(), savedAt: BUNDLED_CATALOG_DATE };
}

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
  const libraryRequest = useRef(0);
  const refreshedAt = useRef(0);

  const reloadSaved = useCallback(async () => setSaved(await listSavedBooks()), []);

  const refreshLibrary = useCallback<LibraryContextValue["refreshLibrary"]>(async () => {
    if (!accountId) return "signed-out";
    const turn = ++libraryRequest.current;
    const library = await fetchMyLibrary();
    if (!library.signedIn || library.error === "session-expired") return "signed-out";
    if (library.error) return "unreachable";
    // Only the newest answer counts, so a slow older one cannot lock a book again.
    if (turn === libraryRequest.current) {
      setEntries(library.entries);
      void saveLibrary(accountId, library.entries);
    }
    return new Set(library.entries.map((e) => e.bookId));
  }, [accountId]);

  const refresh = useCallback(async () => {
    const turn = ++request.current;
    setRefreshing(true);
    const [catalog] = await Promise.all([fetchCatalog(), refreshLibrary()]);
    if (turn !== request.current) return;
    if (catalog.source === "api") {
      setBooks(catalog.books);
      setStaleSince(null);
      refreshedAt.current = Date.now();
      // Ownership belongs to the account, not to the shared catalogue copy.
      void saveCatalog(catalog.books.map((b) => ({ ...b, owned: undefined })));
    } else {
      const local = await localCatalog();
      if (turn !== request.current) return;
      setBooks(local.books);
      setStaleSince(local.savedAt);
    }
    setRefreshing(false);
  }, [refreshLibrary]);

  // First paint from the device.
  useEffect(() => {
    void localCatalog().then((local) => setBooks((current) => (current.length ? current : local.books)));
  }, []);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    void (async () => {
      const local = accountId ? await getSavedLibrary(accountId) : null;
      if (!active) return;
      // An answer still on its way for the previous account must not land here.
      libraryRequest.current++;
      setEntries(local ?? []);
      await reloadSaved();
      if (active) await refresh();
    })();
    return () => {
      active = false;
    };
    // A new access token means the service may now answer for this account.
  }, [ready, accountId, session?.access_token, refresh, reloadSaved]);

  // Android keeps an app in memory for days, so opening it is often not a launch.
  useEffect(() => {
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active" && Date.now() - refreshedAt.current > REFRESH_AFTER_MS) void refresh();
    });
    return () => app.remove();
  }, [refresh]);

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
      refreshLibrary,
      entries,
      ownedIds: new Set([...entries.map((e) => e.bookId), ...(accountId ? books.filter((b) => b.owned).map((b) => b.id) : [])]),
      saved: visible,
      savedIds: new Set(visible.map((b) => b.bookId)),
      downloading,
      download,
      keep,
      remove,
    };
  }, [books, refreshing, staleSince, refresh, refreshLibrary, entries, saved, accountId, downloading, download, keep, remove]);

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used inside LibraryProvider");
  return ctx;
}
