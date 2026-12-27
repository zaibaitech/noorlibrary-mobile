import { foldArabic, foldEnglish, foldText, matchesQuery, searchPassages, stripVowels } from "../src/lib/search";

describe("Arabic folding", () => {
  it("ignores vowel marks (tashkeel)", () => {
    expect(foldArabic("الْحَمْدُ لِلَّهِ")).toBe("الحمد لله");
    expect(foldText("الْحَمْدُ")).toBe(foldText("الحمد"));
  });

  it("folds alif, ya, hamza and ta marbuta variants and tatweel", () => {
    expect(foldArabic("أحمد")).toBe("احمد");
    expect(foldArabic("إسلام")).toBe("اسلام");
    expect(foldArabic("آمن")).toBe("امن");
    expect(foldArabic("مصطفى")).toBe("مصطفي");
    expect(foldArabic("صلاة")).toBe("صلاه");
    expect(foldArabic("مسـجد")).toBe("مسجد");
  });

  it("strips vowels for display without changing letters", () => {
    expect(stripVowels("بِسْمِ اللَّهِ")).toBe("بسم الله");
  });
});

describe("English folding", () => {
  it("ignores case, accents and apostrophes", () => {
    expect(foldEnglish("’Ubudiyyah")).toBe("ubudiyyah");
    expect(foldEnglish("Muslim's")).toBe("muslims");
    expect(foldEnglish("Qur’an")).toBe("quran");
  });
});

describe("catalogue matching", () => {
  it("matches every query word after folding", () => {
    expect(matchesQuery("Mukhtasar al-Akhdari مختصر الأخضري", "اخضري")).toBe(true);
    expect(matchesQuery("The Balance of Spiritual Stations in the Muslim’s Life", "muslims life")).toBe(true);
    expect(matchesQuery("Al-Risala", "bukhari")).toBe(false);
    expect(matchesQuery("anything", "   ")).toBe(true);
  });
});

describe("in-book search", () => {
  const passages = [
    { unitId: "a.p01", chapterId: "a", chapterTitle: "Opening", text: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ In the name of Allah" },
    { unitId: "w.p01", chapterId: "w", chapterTitle: "Wudu", text: "فرائض الوضوء سبعة The obligations of wudu are seven" },
    { unitId: "w.p02", chapterId: "w", chapterTitle: "Wudu", text: "Servitude (’ubudiyyah) to Allah" },
  ];

  it("finds vowelled Arabic with an unvowelled query", () => {
    const hits = searchPassages(passages, "بسم الله");
    expect(hits.map((h) => h.unitId)).toEqual(["a.p01"]);
  });

  it("finds unvowelled text with a vowelled query", () => {
    expect(searchPassages(passages, "الوُضُوء").map((h) => h.unitId)).toEqual(["w.p01"]);
  });

  it("ignores apostrophes in English", () => {
    expect(searchPassages(passages, "ubudiyyah").map((h) => h.unitId)).toEqual(["w.p02"]);
  });

  it("returns nothing for an empty query or no match", () => {
    expect(searchPassages(passages, "")).toEqual([]);
    expect(searchPassages(passages, "zzzz")).toEqual([]);
  });
});
