import { useCallback, useState } from "react";
import { useLibrary } from "../state/LibraryProvider";

/** Spinner state for pull-to-refresh: background refreshes stay silent, only the reader's own pull shows. */
export function usePullToRefresh() {
  const { refresh } = useLibrary();
  const [pulling, setPulling] = useState(false);
  const pull = useCallback(async () => {
    setPulling(true);
    await refresh();
    setPulling(false);
  }, [refresh]);
  return { pulling, pull };
}
