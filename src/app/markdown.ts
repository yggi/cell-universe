import { wikiTarget } from '../core';
// A page's prose as blocks and runs (decision 042), the markdown SilverBullet writes: headings, paragraphs (a line's
// break inside one is a space, as CommonMark joins them), lists, quotes, rules and fenced code, and inline code,
// strong, emphasis, wiki links and links. Read into data, never into HTML, so the view draws it with no markup injected.
export type Run =
  | { readonly t: 'text'; readonly v: string }
  | { readonly t: 'code'; readonly v: string }
  | { readonly t: 'strong'; readonly runs: readonly Run[] }
  | { readonly t: 'em'; readonly runs: readonly Run[] }
  | { readonly t: 'wiki'; readonly page: string; readonly label: string }
  | { readonly t: 'link'; readonly href: string; readonly runs: readonly Run[] };

export type Block =
  | { readonly t: 'h'; readonly level: number; readonly runs: readonly Run[] }
  | { readonly t: 'p'; readonly runs: readonly Run[] }
  | { readonly t: 'list'; readonly ordered: boolean; readonly items: readonly (readonly Run[])[] }
  | { readonly t: 'quote'; readonly runs: readonly Run[] }
  | { readonly t: 'fence'; readonly lang: string; readonly text: string }
  | { readonly t: 'rule' };

const INLINE =
  /`([^`]+)`|\*\*(.+?)\*\*|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])|(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])|\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** A line's runs: its code, strong and emphasised text, wiki links and links; the rest text. */
export function runsOf(text: string): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > at) out.push({ t: 'text', v: text.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ t: 'code', v: m[1] });
    else if (m[2] !== undefined) out.push({ t: 'strong', runs: runsOf(m[2]) });
    else if (m[3] !== undefined || m[4] !== undefined) out.push({ t: 'em', runs: runsOf(m[3] ?? m[4]!) });
    else if (m[5] !== undefined) {
      const link = wikiTarget(m[6] !== undefined ? `${m[5]}|${m[6]}` : m[5]);
      out.push({ t: 'wiki', page: link.page, label: link.label ?? m[5].trim() });
    } else if (/^(https?:|mailto:|#)/.test(m[8]!)) out.push({ t: 'link', href: m[8]!, runs: runsOf(m[7]!) });
    else out.push({ t: 'text', v: m[0] });
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push({ t: 'text', v: text.slice(at) });
  return out;
}

const LIST = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/;

/** A body's blocks, in order. */
export function blocksOf(body: string): Block[] {
  const lines = body.split('\n');
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ t: 'p', runs: runsOf(para.join(' ')) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = /^\s*(```+|~~~+)\s*([\w-]*)/.exec(line);
    if (fence) {
      flush();
      const close = fence[1]!;
      const text: string[] = [];
      for (i++; i < lines.length && !lines[i]!.trim().startsWith(close); i++) text.push(lines[i]!);
      out.push({ t: 'fence', lang: fence[2] ?? '', text: text.join('\n') });
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      out.push({ t: 'h', level: h[1]!.length, runs: runsOf(h[2]!.trim()) });
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      out.push({ t: 'rule' });
      continue;
    }
    const li = LIST.exec(line);
    if (li) {
      flush();
      const ordered = !li[1];
      const items: Run[][] = [];
      for (; i < lines.length; i++) {
        const m = LIST.exec(lines[i]!);
        if (m && !m[1] === ordered) items.push(runsOf(m[3]!));
        else if (lines[i]!.trim() && /^\s{2,}/.test(lines[i]!) && items.length) items[items.length - 1]!.push({ t: 'text', v: ` ${lines[i]!.trim()}` });
        else break;
      }
      i--;
      out.push({ t: 'list', ordered, items });
      continue;
    }
    if (/^>\s?/.test(line)) {
      flush();
      const q: string[] = [];
      for (; i < lines.length && /^>\s?/.test(lines[i]!); i++) q.push(lines[i]!.replace(/^>\s?/, ''));
      i--;
      out.push({ t: 'quote', runs: runsOf(q.join(' ')) });
      continue;
    }
    if (!line.trim()) flush();
    else para.push(line.trim());
  }
  flush();
  return out;
}
