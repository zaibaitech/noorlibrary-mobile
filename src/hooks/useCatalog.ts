import { useCallback, useEffect, useState } from "react";
import { fetchCatalog, fetchMyLibrary } from "../api/mobileApi";
import type { CatalogBook, DataSource, LibraryEntry } from "../api/types";
import { useAuth } from "../state/AppProviders";

export function useCatalog() {
  const { session } = useAuth();
  const [books, setBooks] = useState<CatalogBook[]>([]);
  const [source, setSource] = useState<DataSource>("api");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await fetchCatalog();
    setBooks(result.books);
    setSource(result.source);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, session?.access_token]);

  return { books, source, loading, reload: load };
}

export function useMyLibrary() {
  const { session } = useAuth();
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await fetchMyLibrary();
    setEntries(result.entries);
    setError(result.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, session?.access_token]);

  return { entries, error, loading, reload: load, signedIn: !!session };
}
