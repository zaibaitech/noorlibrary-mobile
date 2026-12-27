import type { Edition } from "../api/types";
import { HIGHLIGHT_COLORS, type Bookmark, type Highlight, type ReadingProgress } from "../storage/localStore";

/** Reading place as the service stores it: one per book. */
export type ProgressItem = Omit<ReadingProgress, "dirty">;

/** A bookmark, or a highlight with an optional note. `deletedAt` marks one the reader removed. */
export type AnnotationItem = {
  bookId: string;
  edition: Edition;
  kind: "bookmark" | "highlight";
  unitId: string;
  chapterId: string;
  label: string;
  color?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
};

const time = (iso: string | undefined) => {
  const t = Date.parse(iso ?? "");
  return Number.isFinite(t) ? t : 0;
};
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
/** One spelling of a time, whatever the database prints. */
const iso = (v: unknown) => (typeof v === "string" && time(v) ? new Date(v).toISOString() : undefined);
const edition = (v: unknown): Edition | undefined => (v === "ar" || v === "en" ? v : undefined);

export const markTime = (m: { updatedAt?: string; createdAt: string }) => m.updatedAt ?? m.createdAt;

/** Last write wins. On a tie the service's copy is taken, so every device ends up with the same one. */
export const remoteWins = (remote: string, local: string | undefined) => time(remote) >= time(local);

export function parseProgress(raw: unknown): ProgressItem | null {
  if (!isRecord(raw)) return null;
  const bookId = str(raw.bookId);
  const ed = edition(raw.edition);
  const updatedAt = iso(raw.updatedAt);
  if (!bookId || !ed || !updatedAt) return null;
  const percent = Number(raw.percent);
  const fraction = Number(raw.fraction);
  return {
    bookId,
    edition: ed,
    unitId: str(raw.unitId) ?? "",
    chapterId: str(raw.chapterId) ?? "",
    percent: Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0,
    fraction: Number.isFinite(fraction) && fraction > 0 && fraction <= 1 ? fraction : undefined,
    sample: raw.sample === true || undefined,
    updatedAt,
  };
}

export function parseAnnotation(raw: unknown): AnnotationItem | null {
  if (!isRecord(raw)) return null;
  const bookId = str(raw.bookId);
  const ed = edition(raw.edition);
  const unitId = str(raw.unitId);
  const updatedAt = iso(raw.updatedAt);
  if (!bookId || !ed || !unitId || !updatedAt || (raw.kind !== "bookmark" && raw.kind !== "highlight")) return null;
  return {
    bookId,
    edition: ed,
    kind: raw.kind,
    unitId,
    chapterId: str(raw.chapterId) ?? "",
    label: str(raw.label) ?? "",
    color: str(raw.color),
    note: str(raw.note),
    createdAt: iso(raw.createdAt) ?? updatedAt,
    updatedAt,
    deletedAt: iso(raw.deletedAt),
  };
}

export function toBookmark(a: AnnotationItem): Bookmark {
  return { unitId: a.unitId, chapterId: a.chapterId, edition: a.edition, label: a.label, createdAt: a.createdAt, updatedAt: a.updatedAt, deletedAt: a.deletedAt, dirty: false };
}

export function toHighlight(a: AnnotationItem): Highlight {
  return { ...toBookmark(a), color: HIGHLIGHT_COLORS.find((c) => c === a.color) ?? "gold", note: a.note };
}

export function fromMark(bookId: string, kind: AnnotationItem["kind"], m: Bookmark | Highlight): AnnotationItem {
  return {
    bookId,
    edition: m.edition,
    kind,
    unitId: m.unitId,
    chapterId: m.chapterId,
    label: m.label,
    color: "color" in m ? m.color : undefined,
    note: "note" in m ? m.note : undefined,
    createdAt: m.createdAt,
    updatedAt: markTime(m),
    deletedAt: m.deletedAt,
  };
}
