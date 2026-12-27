/**
 * Page breaking for the paged reader. The reader measures each passage once, off screen, and this module decides
 * which lines go on which page. A page is a list of slices: "passage `row`, from y to y". Breaks only ever fall
 * between two lines, so text is never cut in half.
 */

/** One measured run inside a passage: text of `lines` equal lines, or a solid block (lines = 1). */
export type Segment = {
  y: number;
  height: number;
  lines: number;
  keepWithNext?: boolean;
  /** How far below the line boundary to cut: Arabic marks hang lower under a line than they rise above the next. */
  drop?: number;
  /** A block that is only divided, between its own lines, when it is taller than a page: a long table row. */
  inner?: { top: number; lineHeight: number };
};
export type RowMeasure = { height: number; segments: Segment[] };
export type Slice = { row: number; from: number; to: number };
export type Page = Slice[];

type Atom = { start: number; end: number };

/**
 * A line height that is a whole number of device pixels. Android rounds every line up to one, so with any other value
 * a paragraph is taller than its lines add up to: the line count comes out wrong and pages break through a line.
 */
export function wholePixelLine(lineHeight: number, density: number, android: boolean): number {
  const pixels = Math.max(1, Math.round(lineHeight * density));
  // A hair under on Android, where rounding noise would otherwise be rounded up to one pixel more.
  return (android ? pixels - 0.01 : pixels) / density;
}

/** Room for text: a whole number of lines, plus what the last one may hang below its boundary. */
export function textAreaHeight(available: number, line: number, drop = 0): number {
  return Math.max(1, Math.floor((available - drop) / line + 1e-6)) * line + drop;
}

function atomsOf(row: RowMeasure, pageHeight: number): Atom[] {
  const atoms: Atom[] = [];
  let carry: number | null = null;
  for (const s of [...row.segments].sort((a, b) => a.y - b.y)) {
    if (s.inner && s.height > pageHeight) {
      const { top, lineHeight } = s.inner;
      const lines = Math.max(1, Math.round((s.height - top * 2) / lineHeight));
      for (let i = 0; i < lines; i++) {
        const start: number = carry ?? s.y + (i ? top + i * lineHeight : 0);
        carry = null;
        atoms.push({ start, end: s.y + (i === lines - 1 ? s.height : top + (i + 1) * lineHeight) });
      }
      continue;
    }
    const lines = Math.max(1, s.lines);
    const lineHeight = s.height / lines;
    const drop = s.drop ?? 0;
    for (let i = 0; i < lines; i++) {
      const start: number = carry ?? s.y + i * lineHeight + (i ? drop : 0);
      carry = null;
      if (s.keepWithNext && i === lines - 1) carry = start;
      else atoms.push({ start, end: s.y + (i + 1) * lineHeight + drop });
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
  // Only for floating-point noise; far less than a pixel.
  const fits = (h: number) => used + h <= pageHeight + 0.05;

  rows.forEach((row, index) => {
    const atoms = atomsOf(row, pageHeight);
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
