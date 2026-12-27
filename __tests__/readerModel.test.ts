import { buildRows, passageView, rowIndexForUnit, searchablePassages } from "../src/lib/readerModel";
import { sanitizeReaderSettings } from "../src/lib/readerSettings";
import sampleAkhdari from "../src/data/sampleAkhdari.json";
import { normalizeContent } from "../src/api/mobileApi";
import { searchPassages } from "../src/lib/search";

const content = normalizeContent(sampleAkhdari, "akhdari", "ar")!;

describe("reader model", () => {
  it("builds heading and passage rows", () => {
    const rows = buildRows(content);
    expect(rows[0].kind).toBe("chapter");
    expect(rowIndexForUnit(rows, content.chapters[0].units[0].id)).toBe(1);
  });

  it("shows vowelled Arabic and translation, and honours display mode", () => {
    const unit = content.chapters[0].units[0];
    const both = passageView(unit, "ar", { vowels: true, mode: "both" });
    expect(both.arabic).toBe(unit.arabicVowelled);
    expect(both.english).toBe(unit.translation);
    expect(passageView(unit, "ar", { vowels: false, mode: "both" }).arabic).toBe(unit.arabic);
    expect(passageView(unit, "ar", { vowels: true, mode: "arabic" }).english).toBeUndefined();
    expect(passageView(unit, "ar", { vowels: true, mode: "english" }).arabic).toBeUndefined();
  });

  it("treats prose Arabic editions as Arabic text", () => {
    const view = passageView({ id: "x", text: "نص عربي" }, "ar", { vowels: true, mode: "both" });
    expect(view.arabic).toBe("نص عربي");
    expect(view.english).toBeUndefined();
  });

  it("searches the bundled sample with folded Arabic", () => {
    const hits = searchPassages(searchablePassages(content), "الحمد لله");
    expect(hits.length).toBeGreaterThan(0);
  });

  it("sanitises stored reader settings", () => {
    expect(sanitizeReaderSettings({ theme: "neon", arabicSize: 200, vowels: "yes" })).toMatchObject({ theme: "system", arabicSize: 44, vowels: true });
  });
});
