import type { LayoutChangeEvent } from "react-native";
import type { LineLayout } from "../lib/paginate";

/** The browser has no onTextLayout, so the web preview reads the lines from the page itself. */
export function webLines(event: LayoutChangeEvent, lineHeight: number): LineLayout[] | null {
  const block = (event.nativeEvent as unknown as { target?: HTMLElement }).target;
  if (!block) return null;
  const top = block.getBoundingClientRect().top;
  const lines: LineLayout[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let line = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    for (const { 0: word, index } of node.data.matchAll(/\S+\s*|\s+/g)) {
      if (word.trim()) {
        range.setStart(node, index);
        range.setEnd(node, index + word.trimEnd().length);
        const box = range.getClientRects()[0];
        if (box) line = Math.max(line, Math.floor(((box.top + box.bottom) / 2 - top) / lineHeight));
      }
      while (lines.length <= line) lines.push({ text: "", y: lines.length * lineHeight });
      lines[line].text += word;
    }
  }
  return lines;
}
