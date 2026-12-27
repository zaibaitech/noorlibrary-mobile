import type { BookContent, Edition, Passage } from "../api/types";
import type { ReaderPalette, ReaderSettings } from "../lib/readerSettings";
import type { ReaderRow } from "../lib/readerModel";
import type { Highlight, HighlightColor } from "../storage/localStore";

export type PassageTarget = { passage: Passage; chapterId: string };

/** Where the reader is. `unitId` is the first passage in view; null in a chapter that has no text in the app. */
export type ReaderPosition = { chapterIndex: number; unitId: string | null; unitIndex: number; endUnitIndex: number; /** How far into that passage the page starts, 0–1. */ fraction?: number };

export type ReaderHandle = { goTo: (chapterIndex: number, unitId?: string) => void };

/** What the paged and the scrolling reader both take. */
export type ReaderViewProps = {
  content: BookContent;
  /** Rows of each chapter: its heading, then its passages. */
  chapters: ReaderRow[][];
  settings: ReaderSettings;
  palette: ReaderPalette;
  arabicUi: boolean;
  start: { chapterIndex: number; unitId?: string; fraction?: number };
  highlights: Map<string, Highlight>;
  bookmarks: Set<string>;
  /** Passage to flash after a jump. */
  flash: string | null;
  insets: { top: number; bottom: number };
  /** Shown before the chapter title in the page header, e.g. "Free sample". */
  badge?: string;
  end: React.ReactNode;
  onPosition: (position: ReaderPosition) => void;
  onTap: () => void;
  onPassage: (target: PassageTarget) => void;
};

export const HIGHLIGHT_FILL: Record<HighlightColor, string> = {
  gold: "rgba(214,170,70,0.32)",
  green: "rgba(70,150,100,0.28)",
  blue: "rgba(70,125,190,0.26)",
  rose: "rgba(200,80,105,0.24)",
};

/** Arabic books turn from left to right. */
export const turnsRtl = (language: Edition) => language === "ar";

export const MARGIN = 26;
export const MAX_COLUMN = 640;
