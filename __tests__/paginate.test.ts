import { edgeIsClear, linesFrom, pageForAnchor, paginate, textAreaHeight, visibleChars, wholePixelLine, type RowMeasure } from "../src/lib/paginate";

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

describe("page breaks on real screens", () => {
  /* Android lays every line out at a whole number of pixels, rounded up. */
  const android = (lines: number, lineHeight: number, density: number): RowMeasure => {
    const height = (lines * Math.ceil(Math.fround(lineHeight * density))) / density;
    return { height: height + 16, segments: [{ y: 0, height, lines: Math.max(1, Math.round(height / lineHeight)) }] };
  };
  const densities = [1.5, 1.75, 2, 2.625, 2.75, 2.8125, 3, 3.5];
  const sizes = Array.from({ length: 32 }, (_, i) => i + 13);

  it("counts lines exactly at every text size, spacing and density", () => {
    // What used to go wrong: 28 dp is 73.5 pixels, which Android makes 74.
    expect(android(90, 28, 2.625).segments[0].lines).not.toBe(90);
    for (const d of densities)
      for (const size of sizes)
        for (const factor of [1.35, 1.65, 1.95, 1.9, 2.1, 2.35]) {
          const line = wholePixelLine(size * factor, d, true);
          for (const n of [1, 30, 90, 400]) expect(android(n, line, d).segments[0].lines).toBe(n);
        }
  });

  it("cuts only between lines and carries every line over exactly once", () => {
    for (const d of densities)
      for (const size of [13, 17, 22, 30, 44])
        for (const factor of [1.65, 2.1]) {
          const line = wholePixelLine(size * factor, d, true);
          const step = Math.round(line * d) / d;
          const height = textAreaHeight(611.3, line);
          expect(height).toBeLessThanOrEqual(611.3);
          expect(Math.abs(height / line - Math.round(height / line))).toBeLessThan(1e-6);
          const rows = [3, 120, 1, 47].map((n) => android(n, line, d));
          const seen: number[][] = rows.map(() => []);
          for (const page of paginate(rows, height)) {
            let used = 0;
            for (const s of page) {
              const text = rows[s.row].segments[0].height;
              const lineAt = (y: number) => y / step;
              const first = lineAt(s.from);
              const last = s.to > text ? text / step : lineAt(s.to);
              expect(Math.abs(first - Math.round(first))).toBeLessThan(0.02);
              expect(Math.abs(last - Math.round(last))).toBeLessThan(0.02);
              for (let i = Math.round(first); i < Math.round(last); i++) seen[s.row].push(i);
              used += Math.min(s.to, text) - s.from;
            }
            expect(used).toBeLessThanOrEqual(height + 0.6);
          }
          expect(seen.map((l) => l.length)).toEqual([3, 120, 1, 47]);
          seen.forEach((lines) => lines.forEach((l, i) => expect(l).toBe(i)));
        }
  });

  it("divides a table row only when it is taller than a page, between its lines", () => {
    const tableRow = (lines: number): RowMeasure => ({ height: lines * 20 + 16, segments: [{ y: 0, height: lines * 20 + 16, lines: 1, inner: { top: 8, lineHeight: 20 } }] });
    expect(paginate([text(2), tableRow(3)], 100)).toHaveLength(2);
    const pages = paginate([tableRow(12)], 100);
    expect(pages.map(([s]) => [s.from, s.to])).toEqual([[0, 88], [88, 188], [188, 256]]);
  });
});

describe("lines as the phone reports them", () => {
  /* Samsung: every line a little different, as with fallback glyphs, accents and justified text. */
  const uneven = (count: number, seed: number) => {
    let y = 0;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const lines = Array.from({ length: count }, (_, i) => {
      const line = { text: `line${seed}-${i} of the text `, y, height: 27 + Math.round(rand() * 9) };
      y += line.height;
      return line;
    });
    const text = lines.map((l) => l.text).join("");
    const row: RowMeasure = { height: y + 6 + 16, segments: [{ y: 6, height: y, lines: Math.round(y / 28), ...linesFrom(lines, text.length) }] };
    return { lines, text, row };
  };

  it("draws every character on exactly one page, in whole lines, and nothing of the next line", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const books = [4, 90, 1, 33].map((n, i) => uneven(n, seed * 10 + i));
      const rows = books.map((b) => b.row);
      const drawn = books.map(() => "");
      for (const page of paginate(rows, 560)) {
        let used = 0;
        for (const s of page) {
          const { text, lines } = books[s.row];
          const segment = rows[s.row].segments[0];
          const range = visibleChars(segment, s.from, s.to) ?? [0, text.length];
          const part = text.slice(...range);
          drawn[s.row] += part;
          const mine = lines.filter((l) => part.includes(l.text));
          // Whole lines only, all of them inside the page, and the next one starting at or below its edge.
          expect(mine.map((l) => l.text).join("")).toBe(part);
          for (const l of mine) expect(l.y + 6 + l.height).toBeLessThanOrEqual(s.to + 0.01);
          const next = lines[lines.indexOf(mine[mine.length - 1]) + 1];
          if (next) expect(next.y + 6).toBeGreaterThanOrEqual(s.to - 0.01);
          expect(edgeIsClear(rows[s.row].segments, s.to)).toBe(true);
          used += Math.min(s.to, 6 + segment.height) - s.from;
        }
        expect(used).toBeLessThanOrEqual(560.05);
      }
      expect(drawn).toEqual(books.map((b) => b.text));
    }
  });

  it("would have cut through lines at evenly spaced heights", () => {
    const { lines, row } = uneven(90, 7);
    const s = { ...row.segments[0], tops: undefined, chars: undefined };
    const edges = paginate([{ ...row, segments: [s] }], 560).map(([slice]) => slice.to - 6);
    expect(edges.slice(0, -1).every((y) => lines.some((l) => Math.abs(l.y - y) < 0.5))).toBe(false);
  });

  it("falls back to a tight edge when the lines do not match the text", () => {
    expect(linesFrom([{ text: "abc", y: 0 }], 5)).toBeUndefined();
    expect(linesFrom([], 0)).toBeUndefined();
    const plain = { y: 0, height: 60, lines: 3 };
    expect(visibleChars(plain, 0, 20)).toBeNull();
    expect(edgeIsClear([plain], 20)).toBe(false);
    expect(edgeIsClear([plain], 60)).toBe(true);
    expect(visibleChars(plain, 60, 90)).toEqual([0, 0]);
  });

  it("does not divide a hyphenated word between two pages", () => {
    const lines = ["one two ", "three under", "standing four ", "five"].map((text, i) => ({ text, y: i * 20 }));
    const segment = { y: 0, height: 80, ...linesFrom(lines, lines.map((l) => l.text).join("").length)! };
    const pages = paginate([{ height: 80, segments: [segment] }], 100);
    expect(pages).toHaveLength(1);
    // Room for two lines of the second paragraph: it stops before the word.
    const split = paginate([{ height: 60, segments: [{ y: 0, height: 60, lines: 3 }] }, { height: 80, segments: [segment] }], 100);
    expect(split.map((p) => p.map((s) => [s.row, s.from, s.to]))).toEqual([[[0, 0, 60], [1, 0, 20]], [[1, 20, 80]]]);
  });
});
