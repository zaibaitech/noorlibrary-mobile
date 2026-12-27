import { setFetch } from "../src/api/mobileApi";
import { syncReading, type SyncSession } from "../src/sync/engine";
import { getAllProgress, getBookmarks, getHighlights, getProgress, saveHighlight, saveProgress, toggleBookmark, removeHighlight, writeJson } from "../src/storage/localStore";

/* Two devices share this process: `mockDevice` is the storage of the one in hand. */
let mockDevice = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockDevice.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockDevice.set(k, v),
    removeItem: async (k: string) => void mockDevice.delete(k),
    getAllKeys: async () => [...mockDevice.keys()],
    multiGet: async (keys: string[]) => keys.map((k) => [k, mockDevice.get(k) ?? null]),
    multiSet: async (pairs: [string, string][]) => pairs.forEach(([k, v]) => mockDevice.set(k, v)),
    multiRemove: async (keys: string[]) => keys.forEach((k) => mockDevice.delete(k)),
  },
}));

type Item = Record<string, unknown> & { updatedAt: string };
/** Behaves like docs/website-patch: last write wins, changes listed in order of arrival. */
function server() {
  const rows = new Map<string, { user: string; path: string; rev: number; item: Item }>();
  const state = { online: true, deployed: true, status: 0, puts: 0, onPut: undefined as undefined | (() => Promise<unknown>), rows };
  let rev = 0;
  const reply = (status: number, body: unknown, type = "application/json") => ({ ok: status < 300, status, headers: { get: () => type }, json: async () => body });
  setFetch((async (input: string, init: RequestInit) => {
    if (!state.online) throw new Error("Network request failed");
    if (!state.deployed) return reply(404, null, "text/html");
    if (state.status) return reply(state.status, {});
    const url = new URL(input);
    const user = (init.headers as Record<string, string>).Authorization.replace("Bearer token-", "");
    const path = url.pathname;
    if (init.method === "PUT") {
      state.puts++;
      const sent = JSON.parse(String(init.body)).items as Item[];
      const out = sent.map((item) => {
        const key = [user, path, item.bookId, path.endsWith("progress") ? "" : [item.edition, item.kind, item.unitId]].join("|");
        const stored = rows.get(key);
        if (!stored || item.updatedAt > stored.item.updatedAt) rows.set(key, { user, path, rev: ++rev, item });
        return rows.get(key)!.item;
      });
      await state.onPut?.();
      return reply(200, { items: out });
    }
    const since = Number(url.searchParams.get("since") ?? 0);
    const found = [...rows.values()].filter((r) => r.user === user && r.path === path && r.rev > since).sort((a, b) => a.rev - b.rev);
    const page = found.slice(0, 2); // small pages, so paging is always exercised
    return reply(200, { items: page.map((r) => r.item), cursor: String(page.at(-1)?.rev ?? since), hasMore: found.length > page.length });
  }) as unknown as typeof fetch);
  return state;
}

const as = (userId: string) => async (): Promise<SyncSession> => ({ userId, token: "token-" + userId });
const sync = (user = "amina") => syncReading(as(user), { baseUrl: "https://example.test" });
const place = (unitId: string, bookId = "risala") => saveProgress({ bookId, edition: "ar", unitId, chapterId: "c1", percent: 10 });
const mark = (unitId: string) => ({ unitId, chapterId: "c1", edition: "ar" as const, label: "نص" });
const tick = () => new Promise((r) => setTimeout(r, 3));

let phone: Map<string, string>;
let tablet: Map<string, string>;
beforeEach(() => {
  phone = new Map();
  tablet = new Map();
  mockDevice = phone;
});
afterEach(() => setFetch(null));

describe("account sync", () => {
  it("carries places, bookmarks, highlights and notes to another device", async () => {
    server();
    await place("u1");
    await toggleBookmark("risala", mark("u1"));
    for (const n of ["u1", "u2", "u3", "u4", "u5"]) await saveHighlight("risala", { ...mark(n), color: "blue", note: "note " + n });
    expect((await sync()).status).toBe("synced");

    mockDevice = tablet;
    const result = await sync();
    expect(result.moved.map((p) => p.bookId)).toEqual(["risala"]);
    expect((await getProgress("risala"))?.unitId).toBe("u1");
    expect(await getBookmarks("risala")).toHaveLength(1);
    expect((await getHighlights("risala")).map((h) => h.note)).toEqual(["note u1", "note u2", "note u3", "note u4", "note u5"]);
  });

  it("lets the last write win, whichever device syncs first", async () => {
    server();
    await place("older");
    await tick();
    mockDevice = tablet;
    await place("newer");
    await sync();
    mockDevice = phone;
    await sync();
    expect((await getProgress("risala"))?.unitId).toBe("newer");
    mockDevice = tablet;
    await sync();
    expect((await getProgress("risala"))?.unitId).toBe("newer");
  });

  it("removes a mark everywhere, and brings back one added again", async () => {
    server();
    await saveHighlight("risala", { ...mark("u1"), color: "gold", note: "n" });
    await sync();
    mockDevice = tablet;
    await sync();
    await removeHighlight("risala", "u1", "ar");
    expect(await getHighlights("risala")).toEqual([]);
    await sync();
    mockDevice = phone;
    await sync();
    expect(await getHighlights("risala")).toEqual([]);
    await saveHighlight("risala", { ...mark("u1"), color: "rose" });
    await sync();
    mockDevice = tablet;
    await sync();
    expect(await getHighlights("risala")).toMatchObject([{ color: "rose" }]);
  });

  it("keeps changes made offline and sends them later, once", async () => {
    const s = server();
    s.online = false;
    await place("u7");
    expect((await sync()).status).toBe("failed");
    s.online = true;
    expect((await sync()).status).toBe("synced");
    expect(s.puts).toBe(1);
    await sync();
    expect(s.puts).toBe(1);
  });

  it("does not lose a page turned while a sync is running", async () => {
    const s = server();
    await place("u1");
    s.onPut = async () => {
      s.onPut = undefined;
      await tick();
      await place("u2");
    };
    await sync();
    expect((await getProgress("risala"))?.unitId).toBe("u2");
    await sync();
    expect([...s.rows.values()][0].item.unitId).toBe("u2");
  });

  it("sends reading data saved by versions without sync", async () => {
    const s = server();
    await writeJson("bookmarks.akhdari", [{ ...mark("a1"), createdAt: "2026-12-01T00:00:00.000Z" }]);
    await writeJson("progress.akhdari", { bookId: "akhdari", edition: "ar", unitId: "a1", chapterId: "c", percent: 3, updatedAt: "2026-12-01T00:00:00.000Z" });
    await sync();
    expect(s.rows.size).toBe(2);
    expect(await getBookmarks("akhdari")).toHaveLength(1);
  });

  it("accepts the service's word when a clock ran ahead", async () => {
    const s = server();
    await place("u1");
    await sync();
    const row = [...s.rows.values()][0];
    row.item = { ...row.item, unitId: "far", updatedAt: "2099-01-01T00:00:00.000Z" };
    row.rev = 99;
    await sync();
    expect((await getProgress("risala"))?.unitId).toBe("far");
    // A page turned after that still counts as newer.
    await place("u9");
    await sync();
    expect([...s.rows.values()][0].item.unitId).toBe("u9");
  });

  it("never mixes two readers on one device", async () => {
    const s = server();
    await place("amina-1");
    await toggleBookmark("risala", mark("u1"));
    await sync("amina");
    await place("amina-2"); // not sent yet
    await sync("bilal");
    expect(await getAllProgress()).toEqual({});
    expect(await getBookmarks("risala")).toEqual([]);
    expect([...s.rows.values()].filter((r) => r.user === "bilal")).toEqual([]);
    await place("bilal-1");
    await sync("bilal");
    await sync("amina");
    expect((await getProgress("risala"))?.unitId).toBe("amina-2");
    expect(await getBookmarks("risala")).toHaveLength(1);
  });

  it("stops when the account changes half way", async () => {
    const s = server();
    await place("u1");
    let calls = 0;
    const result = await syncReading(async () => ({ userId: ++calls > 5 ? "bilal" : "amina", token: "token-amina" }), { baseUrl: "https://example.test" });
    expect(result.status).toBe("signed-out");
    expect(s.puts).toBe(0);
  });

  it("tells apart signed out, not available yet and out of reach", async () => {
    const s = server();
    await place("u1");
    expect((await syncReading(async () => null)).status).toBe("signed-out");
    s.deployed = false;
    expect((await sync()).status).toBe("unsupported");
    s.deployed = true;
    s.status = 401;
    expect((await sync()).status).toBe("signed-out");
    s.status = 500;
    expect((await sync()).status).toBe("failed");
    expect((await getProgress("risala"))?.unitId).toBe("u1");
  });
});
