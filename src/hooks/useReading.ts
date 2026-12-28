import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { getAllProgress, getOpenedBooks, onReadingChange, type OpenedBook, type ReadingProgress } from "../storage/localStore";

/** Books opened on this device (latest first) and the place in each, re-read whenever the screen comes into view. */
export function useReading() {
  const [opened, setOpened] = useState<OpenedBook[]>([]);
  const [progress, setProgress] = useState<Record<string, ReadingProgress>>({});
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const [list, places] = await Promise.all([getOpenedBooks(), getAllProgress()]);
    setOpened(list);
    setProgress(places);
    setLoaded(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  // Places that arrive from another device while the screen is showing.
  useEffect(() => onReadingChange((change) => void (change === "remote" && reload())), [reload]);
  return { opened, progress, loaded, reload };
}

/** The whole book has been read (a finished sample does not count). */
export function isFinished(p: ReadingProgress | undefined): boolean {
  return !!p && !p.sample && p.percent >= 99;
}
