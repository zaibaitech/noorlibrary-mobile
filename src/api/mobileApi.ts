/**
 * Typed client for Noor Library Mobile API v1 (served by noorlibrary.app):
 *   GET /api/mobile/v1/catalog                  (blueprint spelling "catalogue" is tried as a fallback)
 *   GET /api/mobile/v1/books/:id
 *   GET /api/mobile/v1/books/:id/content?edition=en|ar&chapter=<chapterId>
 *   GET /api/mobile/v1/me/library               (Authorization: Bearer <Supabase access token>)
 *
 * The API is not deployed yet, so every call degrades gracefully: the catalogue falls back to the live public
 * /api/published-books plus a bundled snapshot, and book text falls back to bundled samples (Akhdari, Risala,
 * and the free preview of Knowing the Self). No paid text is bundled.
 */
import type {
  BookContent,
  BookDetails,
  CatalogBook,
  ContentAccess,
  ContentChapter,
  DataSource,
  Edition,
  LibraryEntry,
  Passage,
} from "./types";
import builtinCatalog from "../data/builtinCatalog.json";
import publishedCatalog from "../data/publishedCatalog.json";
import sampleAkhdari from "../data/sampleAkhdari.json";
import sampleRisala from "../data/sampleRisala.json";
import sampleKnowingSelfPreview from "../data/sampleKnowingSelfPreview.json";
import { hasArabic } from "../lib/search";

export const DEFAULT_API_BASE_URL = "https://www.noorlibrary.app";

export function apiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_BASE_URL;
  return (fromEnv && fromEnv.trim() ? fromEnv.trim() : DEFAULT_API_BASE_URL).replace(/\/+$/, "");
}

export type TokenProvider = () => Promise<string | null>;

let tokenProvider: TokenProvider = async () => null;

/** The auth layer registers how to read the current Supabase access token. */
export function setTokenProvider(provider: TokenProvider) {
  tokenProvider = provider;
}

export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type FetchLike = typeof fetch;
let fetchImpl: FetchLike | null = null;
/** Tests inject a fake fetch. */
export function setFetch(impl: FetchLike | null) {
  fetchImpl = impl;
}

const TIMEOUT_MS = 15000;

export async function requestJson(
  path: string,
  options: { auth?: boolean; query?: Record<string, string | undefined>; baseUrl?: string } = {},
): Promise<unknown> {
  const base = (options.baseUrl ?? apiBaseUrl()).replace(/\/+$/, "");
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== "") params.set(key, value);
  }
  const qs = params.toString();
  const url = base + path + (qs ? "?" + qs : "");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.auth) {
    const token = await tokenProvider();
    if (token) headers.Authorization = "Bearer " + token;
  }
  const doFetch = fetchImpl ?? fetch;
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;
  try {
    const res = await doFetch(url, { headers, signal: controller?.signal });
    if (!res.ok) throw new ApiError("HTTP " + res.status + " for " + path, res.status);
    const type = res.headers?.get?.("content-type") ?? "";
    if (type && !type.includes("json")) throw new ApiError("Unexpected response for " + path, res.status);
    return await res.json();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(error instanceof Error ? error.message : "Network error");
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ normalising */

type AnyRecord = Record<string, unknown>;
const isRecord = (v: unknown): v is AnyRecord => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" && v.length ? v : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);

function absoluteUrl(url: string | undefined, base = apiBaseUrl()): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//.test(url)) return url;
  return base.replace(/\/+$/, "") + (url.startsWith("/") ? url : "/" + url);
}

function editionOf(label: string): Edition | null {
  const l = label.toLowerCase();
  if (l.startsWith("ar") || l.includes("arab") || l.includes("عرب")) return "ar";
  if (l.startsWith("en") || l.includes("english") || l.includes("انجليز") || l.includes("إنجليز")) return "en";
  return null;
}

/** Turn one catalogue card from any of the known shapes into a CatalogBook. Returns null without an id. */
export function normalizeCatalogBook(raw: unknown, base = apiBaseUrl()): CatalogBook | null {
  if (!isRecord(raw)) return null;
  const inner = isRecord(raw.book) ? raw.book : {};
  const id = str(raw.id) ?? str(raw.bookId) ?? str(raw.book_id) ?? str(inner.id);
  if (!id) return null;
  const pick = (key: string) => raw[key] ?? inner[key];

  const languagesRaw = pick("languages");
  const languages = Array.isArray(languagesRaw) ? languagesRaw.filter((l): l is string => typeof l === "string") : [];
  const original = str(pick("originalLanguage")) ?? str(pick("language"));
  if (!languages.length && original) languages.push(original);

  const editionsRaw = pick("editions");
  let editions: Edition[] = Array.isArray(editionsRaw)
    ? editionsRaw.map((e) => (typeof e === "string" ? editionOf(e) : isRecord(e) && typeof e.edition === "string" ? editionOf(e.edition) : null)).filter((e): e is Edition => !!e)
    : [];
  if (!editions.length) editions = languages.map(editionOf).filter((e): e is Edition => !!e);
  editions = [...new Set(editions)];
  if (!editions.length) editions = [hasArabic(str(pick("title")) ?? "") ? "ar" : "en"];

  const cover = pick("cover") ?? pick("coverUrl") ?? pick("cover_url");
  const coverUrl = absoluteUrl(typeof cover === "string" ? cover : isRecord(cover) ? str(cover.src) ?? str(cover.url) : undefined, base);

  const price = pick("price") ?? pick("priceGmd") ?? pick("price_gmd");
  const paid =
    bool(pick("paid")) ??
    bool(pick("isPaid")) ??
    (typeof pick("free") === "boolean" ? !(pick("free") as boolean) : undefined) ??
    (pick("access") === "paid" ? true : pick("access") === "free" ? false : undefined) ??
    (isRecord(raw.sale) || (typeof price === "number" && price > 0)) ??
    false;

  const subjectsRaw = pick("subjects");
  const status = str(pick("status"));

  return {
    id,
    title: str(pick("title")) ?? id,
    titleAr: str(pick("titleAr")) ?? str(pick("title_ar")),
    subtitle: str(pick("subtitle")),
    author: str(pick("author")) ?? str(pick("authorName")) ?? str(pick("authorShort")) ?? str(pick("author_name")) ?? "",
    authorAr: str(pick("authorAr")) ?? str(pick("authorNameAr")),
    summary: str(pick("summary")),
    description: str(pick("description")),
    descriptionAr: str(pick("descriptionAr")),
    languages: languages.length ? languages : editions.map((e) => (e === "ar" ? "Arabic" : "English")),
    editions,
    subjects: Array.isArray(subjectsRaw) ? subjectsRaw.filter((s): s is string => typeof s === "string") : [],
    paid: !!paid,
    owned: bool(pick("owned")),
    coverUrl,
    readable: bool(pick("readable")) ?? (status ? status === "readable" : true),
    source: id.startsWith("pub-") ? "published" : "builtin",
    publishedAt: str(pick("publishedAt")) ?? str(pick("published_at")) ?? str(pick("createdAt")),
    featured: bool(pick("featured")),
  };
}

export function normalizeCatalog(raw: unknown, base = apiBaseUrl()): CatalogBook[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (isRecord(raw)) {
    for (const key of ["books", "entries", "items", "catalog", "catalogue", "data"]) {
      if (Array.isArray(raw[key])) {
        list = raw[key] as unknown[];
        break;
      }
    }
  }
  const prices = isRecord(raw) && isRecord(raw.prices) ? raw.prices : null;
  const seen = new Set<string>();
  const out: CatalogBook[] = [];
  for (const item of list) {
    const book = normalizeCatalogBook(item, base);
    if (!book || seen.has(book.id)) continue;
    if (prices && prices[book.id]) book.paid = true;
    seen.add(book.id);
    out.push(book);
  }
  return out;
}

function normalizePassage(raw: unknown, translation?: string, notes?: string[]): Passage | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id) ?? str(raw.unitId);
  if (!id) return null;
  const translations = Array.isArray(raw.translations) ? raw.translations : [];
  const firstTranslation = translations.find((t) => isRecord(t) && (t.language === "en" || !t.language));
  const rows = Array.isArray(raw.rows) ? (raw.rows as unknown[]).map((r) => (Array.isArray(r) ? r.map(String) : [String(r)])) : undefined;
  return {
    id,
    number: typeof raw.number === "number" ? raw.number : undefined,
    arabic: str(raw.arabic),
    arabicVowelled: str(raw.arabicVowelled),
    translation: str(raw.translation) ?? str(raw.translationEn) ?? str(raw.english) ?? (isRecord(firstTranslation) ? str(firstTranslation.text) : undefined) ?? translation,
    text: str(raw.text),
    heading: str(raw.heading),
    kind: str(raw.kind),
    rows,
    notes: Array.isArray(raw.notes) ? raw.notes.map(String) : isRecord(firstTranslation) && Array.isArray(firstTranslation.notes) ? firstTranslation.notes.map(String) : notes,
    references: Array.isArray(raw.references) ? (raw.references as unknown[]).filter(isRecord).map((r) => ({ surah: String(r.surah ?? ""), ayah: String(r.ayah ?? "") })) : undefined,
    page: str(raw.page),
  };
}

/** Accepts the website's book JSON ({ chapters: [...] }), possibly wrapped in { content } / { book }. */
export function normalizeContent(raw: unknown, bookId: string, edition: Edition): BookContent | null {
  if (!isRecord(raw)) return null;
  let root: AnyRecord = raw;
  for (const key of ["content", "data", "book"]) {
    if (!Array.isArray(root.chapters) && isRecord(root[key]) && Array.isArray((root[key] as AnyRecord).chapters)) {
      root = { ...(root[key] as AnyRecord), ...Object.fromEntries(Object.entries(raw).filter(([k]) => k !== key)) };
    }
  }
  if (!Array.isArray(root.chapters)) return null;

  const translations = isRecord(root.translations) ? root.translations : null;
  const translationPassages = translations && isRecord(translations.passages) ? translations.passages : translations;
  const translationNotes = isRecord(root.notes) ? root.notes : translations && isRecord(translations.notes) ? translations.notes : null;
  const headingTranslations = isRecord(root.headings) ? root.headings : translations && isRecord(translations.headings) ? translations.headings : null;

  const language: Edition = root.language === "ar" || root.language === "en" ? root.language : edition;
  const chapters: ContentChapter[] = [];
  let translated = 0;
  for (const c of root.chapters as unknown[]) {
    if (!isRecord(c)) continue;
    const units: Passage[] = [];
    for (const u of Array.isArray(c.units) ? c.units : []) {
      const uid = isRecord(u) ? str(u.id) : undefined;
      const t = uid && translationPassages ? str(translationPassages[uid]) : undefined;
      const n = uid && translationNotes && Array.isArray(translationNotes[uid]) ? (translationNotes[uid] as unknown[]).map(String) : undefined;
      const p = normalizePassage(u, t, n);
      if (p) {
        if (p.translation) translated++;
        units.push(p);
      }
    }
    const cid = str(c.id) ?? "chapter-" + chapters.length;
    chapters.push({
      id: cid,
      order: typeof c.order === "number" ? c.order : undefined,
      headingAr: str(c.headingAr),
      headingEn: str(c.headingEn) ?? (headingTranslations ? str(headingTranslations[cid]) : undefined),
      partEn: str(c.partEn),
      partAr: str(c.partAr),
      pdfOnly: isRecord(c.pdfOnly)
        ? { firstPage: Number(c.pdfOnly.firstPage ?? 0), lastPage: Number(c.pdfOnly.lastPage ?? 0), note: str(c.pdfOnly.note), noteAr: str(c.pdfOnly.noteAr) }
        : undefined,
      units,
    });
  }

  const accessRaw = raw.access ?? root.access ?? raw.mode;
  const preview = bool(raw.preview) ?? bool(raw.isPreview) ?? bool(raw.sample) ?? bool(root.preview);
  let access: ContentAccess = accessRaw === "sample" || accessRaw === "preview" || preview === true ? "sample" : "full";
  if (accessRaw === "full" || accessRaw === "owned") access = "full";

  return {
    bookId: str(raw.bookId) ?? str(root.id) ?? bookId,
    edition: root.edition === "ar" || root.edition === "en" ? root.edition : edition,
    language,
    hasTranslation: bool(root.hasTranslation) ?? translated > 0,
    access,
    owned: bool(raw.owned) ?? bool(root.owned),
    contentVersion: str(raw.contentVersion) ?? str(root.contentVersion) ?? (typeof raw.contentVersion === "number" ? String(raw.contentVersion) : undefined),
    chapters,
    totalChapters: typeof raw.totalChapters === "number" ? raw.totalChapters : typeof root.totalChapters === "number" ? root.totalChapters : undefined,
  };
}

export function normalizeLibrary(raw: unknown, base = apiBaseUrl()): LibraryEntry[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (isRecord(raw)) {
    for (const key of ["books", "entries", "items", "library", "data"]) {
      if (Array.isArray(raw[key])) {
        list = raw[key] as unknown[];
        break;
      }
    }
  }
  const out: LibraryEntry[] = [];
  for (const item of list) {
    if (typeof item === "string") {
      out.push({ bookId: item });
      continue;
    }
    const book = normalizeCatalogBook(item, base);
    if (!book) continue;
    out.push({
      bookId: book.id,
      title: book.title,
      titleAr: book.titleAr,
      author: book.author,
      coverUrl: book.coverUrl,
      purchasedAt: isRecord(item) ? str(item.purchasedAt) ?? str(item.purchased_at) ?? str(item.grantedAt) : undefined,
    });
  }
  return out;
}

/* ------------------------------------------------------------------ fallbacks */

export function bundledCatalog(): CatalogBook[] {
  return [...(builtinCatalog as CatalogBook[]), ...(publishedCatalog as CatalogBook[])];
}

const bundledSamples: Record<string, unknown> = {
  akhdari: sampleAkhdari,
  risala: sampleRisala,
  "knowing-the-self": sampleKnowingSelfPreview,
};

export function bundledContent(bookId: string, edition: Edition): BookContent | null {
  const raw = bundledSamples[bookId];
  if (!raw) return null;
  const content = normalizeContent(raw, bookId, edition);
  return content ? { ...content, bundled: true } : null;
}

/* ------------------------------------------------------------------ endpoints */

export type CatalogResult = { books: CatalogBook[]; source: DataSource; note?: string };

export async function fetchCatalog(options: { baseUrl?: string } = {}): Promise<CatalogResult> {
  for (const path of ["/api/mobile/v1/catalog", "/api/mobile/v1/catalogue"]) {
    try {
      const books = normalizeCatalog(await requestJson(path, { auth: true, baseUrl: options.baseUrl }), options.baseUrl);
      if (books.length) return { books, source: "api" };
    } catch {
      // try the next spelling / fallback
    }
  }
  // Fallback: bundled built-in shelf + the live public published-books list (or its bundled snapshot).
  const builtin = builtinCatalog as CatalogBook[];
  try {
    const published = normalizeCatalog(await requestJson("/api/published-books", { baseUrl: options.baseUrl }), options.baseUrl);
    if (published.length) return { books: [...builtin, ...published], source: "fallback", note: "mobile-api-unavailable" };
  } catch {
    // offline
  }
  return { books: bundledCatalog(), source: "fallback", note: "offline" };
}

export async function fetchBook(id: string, options: { baseUrl?: string } = {}): Promise<{ book: BookDetails | null; source: DataSource }> {
  try {
    const raw = await requestJson("/api/mobile/v1/books/" + encodeURIComponent(id), { auth: true, baseUrl: options.baseUrl });
    const root = isRecord(raw) && isRecord(raw.book) && !raw.id ? { ...raw.book, ...Object.fromEntries(Object.entries(raw).filter(([k]) => k !== "book")) } : raw;
    const book = normalizeCatalogBook(root, options.baseUrl);
    if (book) {
      const chaptersRaw = isRecord(root) ? root.chapters ?? root.contents : undefined;
      const chapters = Array.isArray(chaptersRaw)
        ? chaptersRaw.filter(isRecord).map((c, i) => ({ id: str(c.id) ?? String(i), title: str(c.title) ?? str(c.headingEn) ?? str(c.headingAr) ?? "", titleAr: str(c.headingAr) }))
        : undefined;
      return { book: { ...book, chapters, hasSample: isRecord(root) ? bool(root.hasSample) : undefined }, source: "api" };
    }
  } catch {
    // fallback below
  }
  const catalog = await fetchCatalog(options);
  const found = catalog.books.find((b) => b.id === id) ?? bundledCatalog().find((b) => b.id === id) ?? null;
  return { book: found, source: "fallback" };
}

export type ContentResult =
  | { ok: true; content: BookContent; source: DataSource }
  | { ok: false; reason: "unavailable" | "signin-required" | "not-found"; message: string };

export async function fetchBookContent(
  id: string,
  options: { edition?: Edition; chapter?: string; baseUrl?: string } = {},
): Promise<ContentResult> {
  const edition = options.edition ?? "en";
  try {
    const raw = await requestJson("/api/mobile/v1/books/" + encodeURIComponent(id) + "/content", {
      auth: true,
      query: { edition: options.edition, chapter: options.chapter },
      baseUrl: options.baseUrl,
    });
    const content = normalizeContent(raw, id, edition);
    if (content) return { ok: true, content, source: "api" };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      const bundled = bundledContent(id, edition);
      if (bundled && bundled.access === "full") return { ok: true, content: bundled, source: "fallback" };
      return { ok: false, reason: "signin-required", message: "Sign in to read this book." };
    }
  }
  const bundled = bundledContent(id, edition);
  if (bundled) return { ok: true, content: bundled, source: "fallback" };
  return {
    ok: false,
    reason: "unavailable",
    message: "This book's text is not available in the app yet. It will appear once the Noor Library mobile service is live.",
  };
}

export async function fetchMyLibrary(options: { baseUrl?: string } = {}): Promise<{ entries: LibraryEntry[]; source: DataSource; signedIn: boolean; error?: string }> {
  const token = await tokenProvider();
  if (!token) return { entries: [], source: "api", signedIn: false };
  try {
    const raw = await requestJson("/api/mobile/v1/me/library", { auth: true, baseUrl: options.baseUrl });
    return { entries: normalizeLibrary(raw, options.baseUrl), source: "api", signedIn: true };
  } catch (error) {
    const status = error instanceof ApiError ? error.status : undefined;
    return { entries: [], source: "fallback", signedIn: true, error: status === 401 ? "session-expired" : "unavailable" };
  }
}
