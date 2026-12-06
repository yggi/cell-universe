// A cells page's block, as an editor takes it (decision 041): the text between its ```cells fences, and the page with
// it replaced, every other line as it was. Pure, and free of cells itself, so the page can use it without loading cells.

/** A page's cells block: its text, and the page's lines it stands between (its fences), from 0; undefined where it has none. */
export function cellsBlockOf(markdown: string): { readonly text: string; readonly open: number; readonly close: number } | undefined {
  const lines = markdown.split('\n');
  const open = lines.findIndex((l) => /^```cells\s*$/.test(l));
  if (open < 0) return undefined;
  const close = lines.findIndex((l, i) => i > open && /^```\s*$/.test(l));
  if (close < 0) return undefined;
  return { text: lines.slice(open + 1, close).join('\n'), open, close };
}

/** A page with its cells block's text replaced, every other line as it was. */
export function withCellsBlock(markdown: string, text: string): string {
  const b = cellsBlockOf(markdown);
  if (!b) return markdown;
  const lines = markdown.split('\n');
  return [...lines.slice(0, b.open + 1), text.replace(/\n+$/, ''), ...lines.slice(b.close)].join('\n');
}
