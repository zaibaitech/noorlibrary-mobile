import { pageForAnchor, paginate, type RowMeasure } from "../src/lib/paginate";

const text = (lines: number, lh = 20, gap = 10): RowMeasure => ({ height: lines * lh + gap, segments: [{ y: 0, height: lines * lh, lines }] });

describe("paginate", () => {
  it("breaks between lines, loses no line and never overfills a page", () => {
    const rows = [text(3), text(40), text(1), text(7), text(25)];
    const pages = paginate(rows, 205);
    const seen = rows.map(() => [] as [number, number][]);
    for (const page of pages) {
      let lines = 0;
      for (const s of page) {
        expect(s.from % 20).toBe(0);
        const end = Math.min(s.to, rows[s.row].segments[0].height);
        lines = lines + (end - s.from) / 20;
        seen[s.row].push([s.from, end]);
      }
      expect(lines * 20).toBeLessThanOrEqual(205);
    }
    seen.forEach((parts, i) => {
      expect(parts[0][0]).toBe(0);
      parts.forEach((p, k) => k && expect(p[0]).toBe(parts[k - 1][1]));
      expect(parts[parts.length - 1][1]).toBe(rows[i].segments[0].height);
    });
  });

  it("keeps a sub-heading with the line after it", () => {
    const row: RowMeasure = { height: 90, segments: [{ y: 0, height: 30, lines: 1, keepWithNext: true }, { y: 30, height: 60, lines: 3 }] };
    const pages = paginate([text(4, 20, 0), row], 115);
    expect(pages[0].map((s) => s.row)).toEqual([0]);
    expect(pages[1][0]).toMatchObject({ row: 1, from: 0 });
  });

  it("gives a block taller than the page its own page", () => {
    const pages = paginate([text(1), { height: 500, segments: [{ y: 0, height: 500, lines: 1 }] }, text(1)], 100);
    expect(pages).toHaveLength(3);
  });

  it("finds each page again from its own first line", () => {
    const rows = [text(3), text(40), text(9)];
    const pages = paginate(rows, 130);
    pages.forEach((page, i) => expect(pageForAnchor(pages, rows, page[0].row, page[0].from / rows[page[0].row].height)).toBe(i));
  });
});
