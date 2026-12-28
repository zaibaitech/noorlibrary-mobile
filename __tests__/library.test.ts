import { bundledCatalog, fetchFullContent, isCompleteContent, setFetch } from "../src/api/mobileApi";
import type { BookContent } from "../src/api/types";
import { cleanTitle, homeShelves, resolveAuthor, splitBilingualTitle } from "../src/lib/curation";
import { buildShelf, filterShelf } from "../src/lib/shelf";
import { listSavedBooks, loadSavedBook, removeSavedBooks, saveBook } from "../src/storage/downloads";

const mockStore = new Map<string, string>();
const mockFiles = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: async (k: string) => mockStore.get(k) ?? null, setItem: async (k: string, v: string) => void mockStore.set(k, v) },
}));
jest.mock("../src/storage/fileStore", () => ({
  readBookFile: async (n: string) => mockFiles.get(n) ?? null,
  writeBookFile: async (n: string, t: string) => (mockFiles.set(n, t), t.length),
  deleteBookFile: async (n: string) => void mockFiles.delete(n),
}));

const content = (over: Partial<BookContent> = {}): BookContent => ({
  bookId: "b", edition: "en", language: "en", hasTranslation: false, access: "full", chapters: [{ id: "c1", units: [{ id: "u1", text: "Text" }] }], ...over,
});

beforeEach(() => {
  mockStore.clear();
  mockFiles.clear();
});
afterEach(() => setFetch(null));

describe("catalogue clean-up", () => {
  it("repairs file-name titles and leaves good titles alone", () => {
    expect(cleanTitle("How Can We Raise Our Children to Contribute to Africas Development A5 Final 1")).toBe("How Can We Raise Our Children to Contribute to Africa’s Development");
    for (const title of ["Al-Risala", "Nawawi's Forty Hadith", "The Final Hour", "Studies on the African Person"]) expect(cleanTitle(title)).toBe(title);
  });
  it("splits Arabic titles with an English gloss, and nothing else", () => {
    expect(splitBilingualTitle("تفسير ابن كثير — المجلد 1 (Tafsir Ibn Kathir, Vol. 1)")).toEqual({ title: "Tafsir Ibn Kathir, Vol. 1", titleAr: "تفسير ابن كثير — المجلد 1" });
    expect(splitBilingualTitle("The Koran (Rodwell translation)").titleAr).toBeUndefined();
  });
  it("gives every spelling of an author one id", () => {
    const ceesay = bundledCatalog().filter((b) => b.authorId === "omar-ceesay");
    expect(ceesay).toHaveLength(8);
    expect(ceesay.every((b) => b.paid)).toBe(true);
    expect(resolveAuthor("Someone New").id).toBe("someone-new");
  });
  it("puts each book on one Home shelf only", () => {
    const ids = homeShelves(bundledCatalog()).flatMap((s) => s.books.map((b) => b.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length + 2).toBe(bundledCatalog().length);
  });
});

describe("downloads", () => {
  it("keeps whole books only, never samples, excerpts or partial text", async () => {
    expect(await saveBook(content({ access: "sample" }), { paid: false })).toBe(false);
    expect(await saveBook(content({ bundled: true }), { paid: false })).toBe(false);
    expect(await saveBook(content({ totalChapters: 9 }), { paid: false })).toBe(false);
    expect(await saveBook(content(), { paid: true })).toBe(false);
    expect(await listSavedBooks()).toEqual([]);
  });
  it("opens a paid book only for the account that downloaded it", async () => {
    await saveBook(content(), { paid: true, ownerId: "me" });
    expect((await loadSavedBook("b", "en", "me"))?.content.chapters).toHaveLength(1);
    expect(await loadSavedBook("b", "en", "other")).toBeNull();
    expect(await loadSavedBook("b", "en")).toBeNull();
  });
  it("survives parallel downloads and deletes files on removal", async () => {
    await Promise.all(["a", "b", "c"].map((bookId) => saveBook(content({ bookId }), { paid: false })));
    expect(await listSavedBooks()).toHaveLength(3);
    await removeSavedBooks((b) => b.bookId === "a");
    expect(await listSavedBooks()).toHaveLength(2);
    expect(mockFiles.size).toBe(2);
  });
  it("fetches missing chapters one by one", async () => {
    const chapter = (id: string) => ({ id, units: [{ id: id + ".1", text: id }] });
    setFetch((async (input: string) => {
      const url = new URL(input);
      const body = url.pathname.endsWith("/content")
        ? { totalChapters: 3, chapters: [chapter(url.searchParams.get("chapter") ?? "c1")] }
        : { id: "x", title: "X", chapters: ["c1", "c2", "c3"].map((id) => ({ id, title: id })) };
      return { ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => body };
    }) as unknown as typeof fetch);
    const result = await fetchFullContent("x", "en", { baseUrl: "https://example.test" });
    expect(result.ok && result.content.chapters.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
    expect(result.ok && isCompleteContent(result.content)).toBe(true);
  });
});

describe("my books", () => {
  it("shows a book once whatever its states, and keeps bought books missing from the catalogue", () => {
    const books = bundledCatalog();
    const shelf = buildShelf({
      books,
      entries: [{ bookId: "risala" }, { bookId: "gone", title: "Gone" }],
      opened: [{ bookId: "risala", edition: "ar", title: "Al-Risala", paid: false, lastOpenedAt: "2026-01-01" }],
      progress: { risala: { bookId: "risala", edition: "ar", unitId: "", chapterId: "", percent: 100, updatedAt: "" } },
      savedIds: new Set(["risala"]),
    });
    expect(shelf.map((s) => s.book.id).sort()).toEqual(["gone", "risala"]);
    expect(filterShelf(shelf, "finished")).toHaveLength(1);
    expect(filterShelf(shelf, "reading")).toHaveLength(0);
  });
});
