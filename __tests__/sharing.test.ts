import { length, posterTagline, quoteParts, quoteVersions } from "../src/lib/sharing";

describe("quote cards", () => {
  it("offers a passage in each language it has, without reader markup", () => {
    const passage = { id: "1", arabic: "الطهارة", arabicVowelled: "الطَّهَارَةُ", translation: "On *purity*" };
    expect(quoteVersions(passage, "ar", true)).toEqual([{ edition: "ar", text: "الطَّهَارَةُ" }, { edition: "en", text: "On purity" }]);
    expect(quoteVersions(passage, "ar", false)[0].text).toBe("الطهارة");
    expect(quoteVersions({ id: "2", text: "Know yourself." }, "en", true)).toEqual([{ edition: "en", text: "Know yourself." }]);
    expect(quoteVersions({ id: "3", kind: "table", rows: [["a"]] }, "en", true)).toEqual([]);
  });

  it("keeps a short passage whole and counts letters, not vowel marks", () => {
    expect(quoteParts("Short.")).toEqual(["Short."]);
    expect(length("الطَّهَارَةُ")).toBe(7);
  });

  it("splits a long passage at sentences and loses nothing", () => {
    const text = "Al-Ghazali (d. 505 AH) wrote on this at length. He said the heart is a mirror! Does it reflect? It does, when it is clean.";
    const parts = quoteParts(text, 50);
    expect(parts.join(" ")).toBe(text);
    expect(parts[0]).toBe("Al-Ghazali (d. 505 AH) wrote on this at length.");
    const arabic = "ما حكم الماء؟ هو طاهر. وهذا نص أردو۔ ثم قال";
    expect(quoteParts(arabic, 14).join(" ")).toBe(arabic);
  });

  it("marks where one long sentence continues", () => {
    const text = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");
    const parts = quoteParts(text, 100);
    expect(parts.length).toBeGreaterThan(3);
    expect(parts.every((p) => p.length <= 100)).toBe(true);
    expect(parts[0].endsWith("…") && parts[1].startsWith("…")).toBe(true);
    expect(parts.join(" ").replace(/…/g, "")).toBe(text);
  });
});

it("gives a poster one short line", () => {
  const book = { subjects: ["creed"], subtitle: "A long story", languages: ["Arabic", "English"] };
  expect([posterTagline(book, false), posterTagline(book, true)]).toEqual(["Creed", "العقيدة"]);
  expect(posterTagline({ ...book, subjects: [] }, false)).toBe("A long story");
  expect(posterTagline({ ...book, subjects: [], subtitle: undefined }, true)).toBe("العربية · الإنجليزية");
});
