import { ApiError, requestJson } from "../api/mobileApi";
import { announceReadingChange, claimReadingData, exclusive, readAll, readJson, writeJson, type Bookmark, type Highlight, type ReadingProgress } from "../storage/localStore";
import { fromMark, markTime, parseAnnotation, parseProgress, remoteWins, toBookmark, toHighlight, type AnnotationItem, type ProgressItem } from "./merge";

/**
 * Offline-first sync of reading places, bookmarks, highlights and notes. The device is always written first; this
 * then exchanges changes with the service: take what is new there, then send what is new here. Every step can be
 * interrupted and repeated without harm.
 */
const PROGRESS = "/api/mobile/v1/me/progress";
const ANNOTATIONS = "/api/mobile/v1/me/annotations";
const BATCH = 200;
const MAX_PAGES = 100;

export type SyncSession = { userId: string; token: string };
export type SyncResult = {
  /** "unsupported": the website does not have the sync service yet. */
  status: "synced" | "signed-out" | "unsupported" | "failed";
  /** Books whose place was updated from another device. */
  moved: ProgressItem[];
};
type Cursors = { progress?: string; annotations?: string };

class Stopped extends Error {}

export async function syncReading(getSession: () => Promise<SyncSession | null>, options: { baseUrl?: string; /** Runs before anyone hears about the change. */ onMoved?: (moved: ProgressItem[]) => Promise<void> } = {}): Promise<SyncResult> {
  const moved = new Map<string, ProgressItem>();
  let marksChanged = false;
  const done = async (status: SyncResult["status"]): Promise<SyncResult> => {
    if (moved.size) await options.onMoved?.([...moved.values()]);
    if (moved.size || marksChanged) announceReadingChange("remote");
    return { status, moved: [...moved.values()] };
  };

  try {
    const first = await getSession();
    if (!first) return done("signed-out");
    const { userId } = first;
    /** Every request and every write is made for the account the sync started with, or not at all. */
    const session = async () => {
      const now = await getSession();
      if (now?.userId !== userId) throw new Stopped();
      return now;
    };
    const call = async (path: string, init: { query?: Record<string, string | undefined>; body?: unknown } = {}) => {
      const { token } = await session();
      const raw = await requestJson(path, { ...init, token, baseUrl: options.baseUrl, method: init.body ? "PUT" : "GET" });
      await session();
      if (!raw || typeof raw !== "object" || !Array.isArray((raw as { items?: unknown }).items)) throw new ApiError("Unexpected answer for " + path);
      return raw as { items: unknown[]; cursor?: unknown; hasMore?: unknown };
    };
    await claimReadingData(userId);

    /* ---- take what is new on the service */
    const pull = async (path: string, name: keyof Cursors, merge: (items: unknown[]) => Promise<void>) => {
      let cursor = (await readJson<Cursors>("sync.cursors"))?.[name];
      for (let page = 0; page < MAX_PAGES; page++) {
        const answer = await call(path, { query: { since: cursor } });
        await merge(answer.items);
        const next = answer.cursor === undefined || answer.cursor === null ? cursor : String(answer.cursor);
        const moving = next !== cursor;
        cursor = next;
        await writeJson("sync.cursors", { ...(await readJson<Cursors>("sync.cursors")), [name]: cursor });
        if (answer.hasMore !== true || !moving) return;
      }
    };
    await pull(PROGRESS, "progress", (items) => mergeProgress(items, moved));
    await pull(ANNOTATIONS, "annotations", async (items) => {
      if (await mergeAnnotations(items)) marksChanged = true;
    });

    /* ---- send what is new here */
    const places = [...(await readAll<ReadingProgress>("progress")).values()].filter((p) => p.dirty !== false && parseProgress(p));
    for (const batch of batches(places)) {
      const sent = batch.map(({ dirty: _, ...p }) => p);
      const { items } = await call(PROGRESS, { body: { items: sent } });
      await mergeProgress(items, moved, new Map(sent.map((p) => [p.bookId, p.updatedAt])));
    }
    const marks: AnnotationItem[] = [];
    for (const kind of ["bookmark", "highlight"] as const) {
      for (const [bookId, list] of await readAll<(Bookmark | Highlight)[]>(`${kind}s`)) {
        for (const m of list) if (m.dirty !== false) marks.push(fromMark(bookId, kind, m));
      }
    }
    for (const batch of batches(marks.filter(parseAnnotation))) {
      const { items } = await call(ANNOTATIONS, { body: { items: batch } });
      if (await mergeAnnotations(items, new Map(batch.map((a) => [markKey(a), a.updatedAt])))) marksChanged = true;
    }
    return done("synced");
  } catch (error) {
    if (error instanceof Stopped) return done("signed-out");
    if (error instanceof ApiError && !error.blocked && error.status === 401) return done("signed-out");
    // The website answers unknown addresses with its own 404 page.
    if (error instanceof ApiError && error.status === 404) return done("unsupported");
    return done("failed");
  }
}

function batches<T>(list: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += BATCH) out.push(list.slice(i, i + BATCH));
  return out;
}

const markKey = (a: Pick<AnnotationItem, "bookId" | "edition" | "kind" | "unitId">) => JSON.stringify([a.bookId, a.edition, a.kind, a.unitId]);

/**
 * `sent` holds the time of each record just sent. The answer to it is the service's final word, unless the reader
 * has changed the record again in the meantime.
 */
const accepts = (remote: string, local: string | undefined, sent: string | undefined) => (sent !== undefined && sent === local) || remoteWins(remote, local);

function mergeProgress(raw: unknown[], moved: Map<string, ProgressItem>, sent?: Map<string, string>): Promise<void> {
  return exclusive(async () => {
    for (const item of raw) {
      const remote = parseProgress(item);
      if (!remote) continue;
      const key = "progress." + remote.bookId;
      const local = await readJson<ReadingProgress>(key);
      if (!accepts(remote.updatedAt, local?.updatedAt, sent?.get(remote.bookId))) continue;
      await writeJson(key, { ...remote, dirty: false });
      if (!local || local.unitId !== remote.unitId || local.edition !== remote.edition || local.percent !== remote.percent) moved.set(remote.bookId, remote);
    }
  });
}

/** Returns whether anything the reader can see has changed. */
function mergeAnnotations(raw: unknown[], sent?: Map<string, string>): Promise<boolean> {
  return exclusive(async () => {
    const files = new Map<string, AnnotationItem[]>();
    for (const item of raw) {
      const remote = parseAnnotation(item);
      if (!remote) continue;
      const key = `${remote.kind}s.${remote.bookId}`;
      files.set(key, [...(files.get(key) ?? []), remote]);
    }
    let changed = false;
    for (const [key, items] of files) {
      const list = (await readJson<(Bookmark | Highlight)[]>(key)) ?? [];
      for (const remote of items) {
        const index = list.findIndex((m) => m.unitId === remote.unitId && m.edition === remote.edition);
        const local = index >= 0 ? list[index] : undefined;
        if (!accepts(remote.updatedAt, local && markTime(local), sent?.get(markKey(remote)))) continue;
        const next = remote.kind === "bookmark" ? toBookmark(remote) : toHighlight(remote);
        if (!local ? !next.deletedAt : looks(local) !== looks(next)) changed = true;
        if (index >= 0) list[index] = next;
        else list.push(next);
      }
      await writeJson(key, list);
    }
    return changed;
  });
}

const looks = (m: Bookmark | Highlight) => (m.deletedAt ? "" : JSON.stringify([m.label, "color" in m ? m.color : null, ("note" in m && m.note) || null]));
