import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { addOpenedBooks, getOpenedBooks, onReadingChange, readJson, writeJson } from "../storage/localStore";
import { syncReading, type SyncSession } from "../sync/engine";
import type { ProgressItem } from "../sync/merge";
import { supabase, useAuth } from "./AppProviders";
import { useLibrary } from "./LibraryProvider";

/** Wait for a pause in reading before sending, and longer after each failure. */
const SETTLE_MS = 5000;
const RETRY_MS = [15_000, 60_000, 300_000];

export type SyncState = { status: "off" | "syncing" | "synced" | "pending" | "unsupported"; lastSyncedAt: string | null };
type SyncContextValue = SyncState & { syncNow: () => Promise<void> };
const SyncContext = createContext<SyncContextValue>({ status: "off", lastSyncedAt: null, syncNow: async () => {} });

async function getSession(): Promise<SyncSession | null> {
  const session = supabase ? (await supabase.auth.getSession()).data.session : null;
  return session ? { userId: session.user.id, token: session.access_token } : null;
}

/** Keeps places, bookmarks, highlights and notes in step with the account, in the background. */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { account, session } = useAuth();
  const { books } = useLibrary();
  const [state, setState] = useState<SyncState>({ status: "off", lastSyncedAt: null });
  const catalogue = useRef(books);
  catalogue.current = books;
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const failures = useRef(0);
  const unsupported = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const plan = useRef<(ms: number) => void>(() => {});

  /** A book read elsewhere joins this device's shelf. */
  const shelve = useCallback(async (moved: ProgressItem[]) => {
    const known = new Map((await getOpenedBooks()).map((b) => [b.bookId, b]));
    await addOpenedBooks(
      moved.flatMap((p) => {
        const book = catalogue.current.find((b) => b.id === p.bookId);
        const entry = known.get(p.bookId) ?? (book && { bookId: book.id, title: book.title, titleAr: book.titleAr, author: book.author, coverUrl: book.coverUrl, paid: book.paid });
        return entry ? [{ ...entry, edition: p.edition, lastOpenedAt: p.updatedAt }] : [];
      }),
    );
  }, []);

  const syncNow = useCallback((): Promise<void> => {
    if (running.current) {
      again.current = true;
      return running.current;
    }
    const run = (async () => {
      setState((s) => ({ ...s, status: "syncing" }));
      const { status } = await syncReading(getSession, { onMoved: shelve });
      unsupported.current = status === "unsupported";
      failures.current = status === "failed" ? failures.current + 1 : 0;
      if (status === "synced") {
        const now = new Date().toISOString();
        await writeJson("sync.lastSyncedAt", now);
        setState({ status: "synced", lastSyncedAt: now });
      } else {
        setState((s) => ({ ...s, status: status === "unsupported" ? "unsupported" : status === "failed" ? "pending" : "off" }));
      }
      if (status === "failed") plan.current(RETRY_MS[Math.min(failures.current, RETRY_MS.length) - 1]);
    })().finally(() => {
      running.current = null;
      if (again.current) {
        again.current = false;
        plan.current(0);
      }
    });
    running.current = run;
    return run;
  }, [shelve]);

  const signedInAs = session?.user.id;
  useEffect(() => {
    const cancel = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
    if (!signedInAs) {
      plan.current = () => {};
      // An expired session offline still has an account: its changes are waiting, not lost.
      setState((s) => ({ ...s, status: account ? "pending" : "off" }));
      return;
    }
    plan.current = (ms) => {
      cancel();
      timer.current = setTimeout(() => void syncNow(), ms);
    };
    failures.current = 0;
    unsupported.current = false;
    void readJson<string>("sync.lastSyncedAt").then((at) => setState((s) => ({ ...s, lastSyncedAt: s.lastSyncedAt ?? at })));
    void syncNow();
    const stop = onReadingChange((change) => {
      if (change !== "local" || unsupported.current) return;
      if (failures.current === 0) plan.current(SETTLE_MS);
    });
    const app = AppState.addEventListener("change", (next) => {
      // Send the last page before the phone pauses the app; look for other devices' changes on return.
      if (next === "active" || (next === "background" && timer.current)) {
        cancel();
        void syncNow();
      }
    });
    return () => {
      cancel();
      stop();
      app.remove();
    };
  }, [signedInAs, account, syncNow]);

  const value = useMemo(() => ({ ...state, syncNow }), [state, syncNow]);
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export const useSync = () => useContext(SyncContext);
