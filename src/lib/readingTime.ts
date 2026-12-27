import type { ContentChapter } from "../api/types";
import { hasArabic } from "./search";

/** Words a minute. Arabic study texts are read more slowly than English prose. */
const WPM = { english: 200, arabic: 120 };

const words = (text: string | undefined) => (text ? text.split(/\s+/).filter(Boolean).length : 0);

/** Minutes to read each passage of a chapter once, in its main language. */
export function passageMinutes(chapter: Pick<ContentChapter, "units">): number[] {
  return chapter.units.map((u) => {
    const main = u.arabic ?? u.arabicVowelled ?? u.text ?? (u.rows ?? []).flat().join(" ");
    return words(main) / (hasArabic(main) ? WPM.arabic : WPM.english);
  });
}

export function chapterMinutes(chapter: Pick<ContentChapter, "units">): number {
  return passageMinutes(chapter).reduce((a, b) => a + b, 0);
}
