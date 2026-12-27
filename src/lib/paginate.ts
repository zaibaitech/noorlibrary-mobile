/**
 * Page breaking for the paged reader. The reader measures each passage once, off screen, and this module decides
 * which lines go on which page. A page is a list of slices: "passage `row`, from y to y". Breaks only ever fall
 * between two lines, so text is never cut in half.
 */

/** One measured run inside a passage: text of `lines` equal lines, or a solid block (lines = 1). */
export type Segment = { y: number; height: number; lines: number; keepWithNext?: boolean };
export type RowMeasure = { height: number; segments: Segment[] };
export type Slice = { row: number; from: number; to: number };
export type Page = Slice[];

type Atom = { start: number; end: number };

function atomsOf(row: RowMeasure): Atom[] {
  const atoms: Atom[] = [];
  let carry: number | null = null;
  for (const s of [...row.segments].sort((a, b) => a.y - b.y)) {
    const lines = Math.max(1, s.lines);
    const lineHeight = s.height / lines;
    for (let i = 0; i < lines; i++) {
      const start: number = carry ?? s.y + i * lineHeight;
      carry = null;
      if (s.keepWithNext && i === lines - 1) carry = start;
      else atoms.push({ start, end: s.y + (i + 1) * lineHeight });
    }
  }
  if (carry !== null || !atoms.length) atoms.push({ start: carry ?? 0, end: row.height });
  return atoms;
}

/** Greedy page fill. `rows` are the measured passages of one chapter, in order. */
export function paginate(rows: RowMeasure[], pageHeight: number): Page[] {
  if (pageHeight <= 0) return [];
  const pages: Page[] = [];
  let page: Page = [];
  let used = 0;
  const flush = () => {
    if (page.length) pages.push(page);
    page = [];
    used = 0;
  };
  // Half a pixel of tolerance: measured heights are rounded to device pixels.
  const fits = (h: number) => used + h <= pageHeight + 0.5;

  rows.forEach((row, index) => {
    const atoms = atomsOf(row);
    let slice: Slice | null = null;
    atoms.forEach((atom, i) => {
      if (slice && fits(atom.end - slice.to)) {
        used += atom.end - slice.to;
        slice.to = atom.end;
      } else {
        // Space above the first line is kept, except at the top of a page.
        let from: number = i === 0 && page.length ? 0 : atom.start;
        if (slice || (page.length && !fits(atom.end - from))) {
          flush();
          from = atom.start;
        }
        slice = { row: index, from, to: atom.end };
        page.push(slice);
        used += atom.end - from;
      }
      // Trailing space of the passage; it may hang over the bottom edge.
      if (i === atoms.length - 1 && row.height > slice.to) {
        used += row.height - slice.to;
        slice.to = row.height;
      }
    });
  });
  flush();
  return pages;
}

/** Page that shows the point `fraction` (0–1) of the way through a passage. */
export function pageForAnchor(pages: Page[], rows: RowMeasure[], row: number, fraction: number): number {
  const y = fraction * (rows[row]?.height ?? 0) + 0.5;
  let last = -1;
  for (let p = 0; p < pages.length; p++) {
    for (const s of pages[p]) {
      if (s.row > row) return Math.max(0, last);
      if (s.row === row) {
        last = p;
        if (y < s.to) return p;
      }
    }
  }
  return last;
}
