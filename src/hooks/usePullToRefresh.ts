import { useCallback, useState } from "react";
import { useLibrary } from "../state/LibraryProvider";
import { useSync } from "../state/SyncProvider";

/** Spinner state for pull-to-refresh: background refreshes stay silent, only the reader's own pull shows. */
export function usePullToRefresh() {
  const { refresh } = useLibrary();
  const { syncNow } = useSync();
  const [pulling, setPulling] = useState(false);
  const pull = useCallback(async () => {
    setPulling(true);
    void syncNow();
    await refresh();
    setPulling(false);
  }, [refresh, syncNow]);
  return { pulling, pull };
}
