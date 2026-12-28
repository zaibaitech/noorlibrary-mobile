import { BUNDLED_CATALOG_DATE, bundledCatalog } from "../src/api/mobileApi";
import { supabaseConfig } from "../src/auth/supabaseProject";
import fallback from "../src/data/fallbackCatalog.json";
import { cleanTitle } from "../src/lib/curation";
import { bookUrl, passageUrl, screenForLink } from "../src/lib/links";
import { isSubheading, passageView } from "../src/lib/readerModel";
import { DEFAULT_READER_SETTINGS, sanitizeReaderSettings } from "../src/lib/readerSettings";
import { swipeStep, tapStep } from "../src/lib/turning";
import { bodyStyle } from "../src/reader/bodyStyle";

jest.mock("react-native", () => ({ Platform: { OS: "android" }, PixelRatio: { get: () => 2.625, roundToNearestPixel: (n: number) => Math.round(n * 2.625) / 2.625 } }));

describe("page turning", () => {
  it("English: right or a swipe to the left goes on", () => {
    expect([tapStep(0.9, false), tapStep(0.1, false), tapStep(0.5, false)]).toEqual([1, -1, 0]);
    expect([swipeStep(-200, 0, 400, false), swipeStep(200, 0, 400, false)]).toEqual([1, -1]);
  });
  it("Arabic: left or a swipe to the right goes on", () => {
    expect([tapStep(0.1, true), tapStep(0.9, true), tapStep(0.5, true)]).toEqual([1, -1, 0]);
    expect([swipeStep(200, 0, 400, true), swipeStep(-200, 0, 400, true)]).toEqual([1, -1]);
  });
  it("a short flick turns, a small drag or one taken back does not", () => {
    expect(swipeStep(-30, -0.8, 400, false)).toBe(1);
    expect(swipeStep(-30, -0.1, 400, false)).toBe(0);
    expect(swipeStep(-30, 0.8, 400, false)).toBe(0);
  });
});

describe("body text", () => {
  const view = (heading: string | undefined, text: string, kind?: string) => passageView({ id: "x", heading, text, kind }, "en", { vowels: true, mode: "both" });

  it("is justified unless the reader chooses otherwise", () => {
    expect(bodyStyle(DEFAULT_READER_SETTINGS, false).textAlign).toBe("justify");
    expect(bodyStyle(DEFAULT_READER_SETTINGS, true)).toMatchObject({ textAlign: "justify", direction: "rtl" });
    const left = sanitizeReaderSettings({ alignment: "start" });
    expect([bodyStyle(left, false).textAlign, bodyStyle(left, true).textAlign]).toEqual(["left", "right"]);
    expect(sanitizeReaderSettings({ fontSize: 1 }).alignment).toBe("justify");
  });
  it("prints stray lines filed as headings as body text", () => {
    for (const line of ["particular emphasis on the Senegambian region.", "What I experience I shall not try to say;", "“Read in the Name of your Lord Who created", "شمطاء يُنكر لونها وتغيَّرت *** مكروهة للشمِّ والتقبيل", "قال سفيان: قصه علينا الزُهري"]) {
      expect(isSubheading(line)).toBe(false);
      expect(view(line, "Text")).toMatchObject({ heading: undefined, lead: line });
    }
    for (const line of ["The First Objective", "Notes", "باب: الأمراء من قريش", "كتاب الاستئذان", "Chapter 2."]) expect(view(line, "Text")).toMatchObject({ heading: line, lead: undefined });
  });
  it("does not add a second bullet, and sets an Arabic quotation as Arabic", () => {
    expect([view(undefined, "1. One", "item").item, view(undefined, "• Two", "item").item, view(undefined, "Three", "item").item]).toEqual([false, false, true]);
    expect(view(undefined, "إنما الأعمال بالنيات (Bukhari)").arabic).toBeTruthy();
    expect(view(undefined, "He said ﷺ and so on, بسم").english).toBeTruthy();
  });
});

describe("links", () => {
  it("opens website links on the right screen", () => {
    expect(screenForLink("https://www.noorlibrary.app/book/risala")).toBe("/book/risala");
    expect(screenForLink(bookUrl("pub-1"))).toBe("/book/pub-1");
    expect(screenForLink("https://www.noorlibrary.app/author/omar-ceesay?x=1")).toBe("/author/omar-ceesay");
    expect(screenForLink(passageUrl("risala", "ar", "s01.p02"))).toBe("/reader/risala?passage=s01.p02&edition=ar");
    expect(screenForLink("https://www.noorlibrary.app/books")).toBe("/");
  });
  it("leaves everything else to the router", () => {
    for (const link of ["noorlibrary://book/risala", "/book/risala", "https://evil.example/book/risala"]) expect(screenForLink(link)).toBe(link);
  });
});

describe("bundled catalogue", () => {
  it("is dated and has no print-file titles", () => {
    expect(Date.parse(BUNDLED_CATALOG_DATE)).toBeGreaterThan(0);
    expect(bundledCatalog()).toHaveLength(fallback.books.length);
    for (const { title } of fallback.books) expect(cleanTitle(title)).toBe(title);
  });
});

describe("Supabase project", () => {
  const key = (ref: string) => ["h", Buffer.from(JSON.stringify({ ref })).toString("base64url"), "s"].join(".");
  const noor = "https://iftewbtrsheoyiikfjoe.supabase.co";
  it("accepts Noor Library's project and no other", () => {
    expect(supabaseConfig(noor + "/", key("iftewbtrsheoyiikfjoe"))?.url).toBe(noor);
    expect(supabaseConfig(noor, "sb_publishable_x")).not.toBeNull();
    expect(supabaseConfig("https://otherproject.supabase.co", key("otherproject"))).toBeNull();
    expect(supabaseConfig(noor, key("otherproject"))).toBeNull();
    expect(supabaseConfig(undefined, undefined)).toBeNull();
  });
});
