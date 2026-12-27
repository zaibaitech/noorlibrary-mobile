// Refresh the catalogue that ships inside the app from the live service. Run before every release:
//   npm run refresh-catalog
import { writeFileSync } from "node:fs";

const base = (process.env.EXPO_PUBLIC_API_BASE_URL || "https://www.noorlibrary.app").replace(/\/+$/, "");
const res = await fetch(base + "/api/mobile/v1/catalog", { headers: { Accept: "application/json" } });
if (!res.ok) throw new Error(`Catalogue answered HTTP ${res.status}`);
const body = await res.json();
const list = Array.isArray(body) ? body : ["books", "entries", "items", "catalog", "catalogue", "data"].map((k) => body[k]).find(Array.isArray);
if (!list?.length) throw new Error("The catalogue came back empty; the bundled copy was left as it is.");
writeFileSync(new URL("../src/data/liveCatalog.json", import.meta.url), JSON.stringify(list, null, 2) + "\n");
console.log(`Saved ${list.length} books.`);
