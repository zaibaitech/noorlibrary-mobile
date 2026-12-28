// Refresh the catalogue that ships inside the app (src/data/fallbackCatalog.json) from the live service. It is only
// shown on a first start without internet. Run before every release:
//   npm run sync-fallback-catalog
import { writeFileSync } from "node:fs";

const base = (process.env.EXPO_PUBLIC_API_BASE_URL || "https://www.noorlibrary.app").replace(/\/+$/, "");
const res = await fetch(base + "/api/mobile/v1/catalog", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
if (!res.ok || !res.headers.get("content-type")?.includes("json")) throw new Error(`The catalogue answered HTTP ${res.status} (${res.headers.get("content-type")}). The bundled copy was left as it is.`);
const { books } = await res.json();
if (!Array.isArray(books) || !books.length || books.some((b) => !b?.id || !b?.title)) throw new Error("The catalogue came back empty or incomplete. The bundled copy was left as it is.");

// Print-file names that end up in titles: "… A5 Final 1", ".docx". The app cleans live titles the same way
// (cleanTitle in src/lib/curation.ts); a test checks that nothing here still needs cleaning.
const clean = (title) =>
  title
    .replace(/\.(pdf|docx?|epub|indd)$/i, "")
    .replace(/[\s_-]+(a[45]|b5|6x9)\b([\s_-]*(final|print|v?\d+))*$/i, "")
    .replace(/[\s_-]+final([\s_-]*v?\d+)?$/i, "")
    .replace(/\bAfricas\b/g, "Africa’s")
    .trim();

const out = books.map(({ owned: _, ...book }) => {
  const title = clean(book.title);
  if (title !== book.title) console.log(`Cleaned: "${book.title}" -> "${title}". Better to correct it on the website too.`);
  return { ...book, title };
});
writeFileSync(new URL("../src/data/fallbackCatalog.json", import.meta.url), JSON.stringify({ generatedAt: new Date().toISOString(), books: out }, null, 2) + "\n");
console.log(`Saved ${out.length} books.`);
