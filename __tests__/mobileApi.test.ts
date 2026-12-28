import {
  bundledCatalog,
  fetchBookContent,
  fetchCatalog,
  fetchMyLibrary,
  normalizeCatalog,
  normalizeContent,
  normalizeLibrary,
  setFetch,
  setTokenProvider,
} from "../src/api/mobileApi";

type Call = { url: string; headers: Record<string, string> };

function mockFetch(routes: Record<string, { status?: number; body?: unknown }>) {
  const calls: Call[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const path = new URL(url).pathname;
    const route = routes[path];
    const status = route?.status ?? (route ? 200 : 404);
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => "application/json" },
      json: async () => route?.body ?? {},
    } as unknown as Response;
  }) as typeof fetch;
  setFetch(impl);
  return calls;
}

afterEach(() => {
  setFetch(null);
  setTokenProvider(async () => null);
});

describe("normalising", () => {
  it("reads catalogue cards in the published-books shape", () => {
    const books = normalizeCatalog(
      {
        entries: [
          { id: "pub-1", title: "Book", authorShort: "Author", languages: ["Arabic"], book: { cover: { src: "/api/covers/pub-1" } }, sale: { amount: 5, currency: "USD" } },
          { id: "pub-2", title: "Free", languages: ["English"] },
        ],
        prices: {},
      },
      "https://www.noorlibrary.app",
    );
    expect(books).toHaveLength(2);
    expect(books[0]).toMatchObject({ id: "pub-1", author: "Author", paid: true, editions: ["ar"], coverUrl: "https://www.noorlibrary.app/api/covers/pub-1" });
    expect(books[1].paid).toBe(false);
  });

  it("normalises website book JSON with translations and sample access", () => {
    const content = normalizeContent(
      {
        access: "preview",
        chapters: [{ id: "c1", headingAr: "باب", units: [{ id: "c1.p01", arabic: "نص", arabicVowelled: "نَصٌّ" }] }],
        translations: { passages: { "c1.p01": "Text" } },
      },
      "akhdari",
      "ar",
    );
    expect(content?.access).toBe("sample");
    expect(content?.hasTranslation).toBe(true);
    expect(content?.chapters[0].units[0].translation).toBe("Text");
  });

  it("normalises library entries, including plain ids", () => {
    expect(normalizeLibrary({ books: ["a", { bookId: "b", title: "B" }] }).map((e) => e.bookId)).toEqual(["a", "b"]);
  });
});

describe("endpoints", () => {
  it("uses /api/mobile/v1/catalog when it exists", async () => {
    const calls = mockFetch({ "/api/mobile/v1/catalog": { body: { books: [{ id: "akhdari", title: "Akhdari", paid: false }] } } });
    const result = await fetchCatalog({ baseUrl: "https://example.test" });
    expect(result.source).toBe("api");
    expect(result.books[0].id).toBe("akhdari");
    expect(calls[0].url).toBe("https://example.test/api/mobile/v1/catalog");
  });

  it("falls back to catalogue spelling, then to the bundled catalogue", async () => {
    mockFetch({ "/api/mobile/v1/catalogue": { body: [{ id: "risala", title: "Al-Risala" }] } });
    expect((await fetchCatalog({ baseUrl: "https://example.test" })).books[0].id).toBe("risala");

    mockFetch({});
    const fallback = await fetchCatalog({ baseUrl: "https://example.test" });
    expect(fallback.source).toBe("fallback");
    expect(fallback.books.length).toBe(bundledCatalog().length);
  });

  it("returns bundled sample text when the content endpoint is missing", async () => {
    mockFetch({});
    const result = await fetchBookContent("akhdari", { edition: "ar", baseUrl: "https://example.test" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.content.bundled).toBe(true);
      expect(result.content.chapters.length).toBeGreaterThan(0);
    }
    const missing = await fetchBookContent("pub-unknown", { baseUrl: "https://example.test" });
    expect(missing.ok).toBe(false);
  });

  it("passes edition and chapter, and sends the bearer token", async () => {
    setTokenProvider(async () => "token-123");
    const calls = mockFetch({
      "/api/mobile/v1/books/risala/content": { body: { chapters: [{ id: "c", units: [{ id: "c.p01", arabic: "نص" }] }] } },
    });
    const result = await fetchBookContent("risala", { edition: "ar", chapter: "c", baseUrl: "https://example.test" });
    expect(result.ok && result.source).toBe("api");
    expect(calls[0].url).toBe("https://example.test/api/mobile/v1/books/risala/content?edition=ar&chapter=c");
    expect(calls[0].headers.Authorization).toBe("Bearer token-123");
  });

  it("sends the bearer token to /me/library and stays empty when signed out", async () => {
    let calls = mockFetch({ "/api/mobile/v1/me/library": { body: { books: [{ id: "knowing-the-self", title: "Knowing the Self" }] } } });
    expect((await fetchMyLibrary({ baseUrl: "https://example.test" })).signedIn).toBe(false);
    expect(calls).toHaveLength(0);

    setTokenProvider(async () => "abc");
    calls = mockFetch({ "/api/mobile/v1/me/library": { body: { books: [{ id: "knowing-the-self", title: "Knowing the Self" }] } } });
    const lib = await fetchMyLibrary({ baseUrl: "https://example.test" });
    expect(lib.entries[0].bookId).toBe("knowing-the-self");
    expect(calls[0].headers.Authorization).toBe("Bearer abc");
  });
});

describe("shapes the live service sends (checked 27 December 2026)", () => {
  const live = {
    id: "knowing-the-self", title: "Knowing the Self", titleAr: "معرفة النفس", author: "Abu Abdur-Rahman Omar Ibn Alhagie Abdullah Ceesay Ibn Alhagie Jibel Fana Sow Ceesay",
    authorAr: "أبي عبد الرحمن عمر بن الحاج عبد الله سيس بن الحاج جبل فانه صو سيس", description: "Short.", descriptionFull: "The full description.",
    coverUrl: "/covers/a.jpg", coverUrlAr: "/covers/a-ar.jpg", languages: ["English", "Arabic"], editions: [{ id: "en", language: "English" }, { id: "ar", language: "Arabic" }],
    subjects: [{ id: "self", label: "The self and the heart" }], isPaid: true, chapterCount: 78,
  };

  it("reads books", () => {
    const [paid, free] = normalizeCatalog({ version: 1, books: [live, { id: "risala", title: "Al-Risala", isPaid: false, owned: true }] }, "https://x.test");
    expect(paid).toMatchObject({ authorId: "omar-ceesay", author: "Omar Ceesay", subjects: ["self"], editions: ["en", "ar"], paid: true, sections: 78, description: "The full description.", coverUrlAr: "https://x.test/covers/a-ar.jpg" });
    expect(free.owned).toBeUndefined();
  });

  it("recognises a sample and who made the edition", () => {
    const chapters = [{ id: "c", headingEn: "One", units: [{ id: "c.1", number: 1, text: "Text" }] }];
    const content = normalizeContent({ version: 1, id: "k", edition: "en", source: "builtin", isSample: true, accessLevel: "sample", totalChapters: 78, content: { source: { translator: "Sidy Ahmad Gassama" }, chapters }, chapters }, "k", "en");
    expect(content).toMatchObject({ access: "sample", totalChapters: 78, source: { translator: "Sidy Ahmad Gassama" } });
  });

  it("does not mistake a security checkpoint page for a sign-in request", async () => {
    setFetch((async () => ({ ok: false, status: 403, headers: { get: () => "text/html; charset=utf-8" }, json: async () => ({}) })) as unknown as typeof fetch);
    expect(await fetchBookContent("pub-x", { baseUrl: "https://x.test" })).toEqual({ ok: false, reason: "unavailable" });
  });
});
