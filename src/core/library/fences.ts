// A page's body cut at its fenced blocks (decision 088): prose, and each block a provider declares by its fence's name
// (` ```query `, ` ```setup `, ` ```lamps `, …), with the words after the name as its arguments (`area=mimic`), as
// SilverBullet fences its own. A fence no one declares is prose, drawn as code.

/** A fenced block: its name, its arguments, its text, and which of its name's blocks it is, from 0. */
export interface Fenced {
  readonly fence: string;
  readonly args: Readonly<Record<string, string>>;
  readonly text: string;
  readonly k: number;
}
export type BodyPart = { readonly prose: string } | Fenced;

/** The words after a fence's name: `key=value` pairs, a bare word `true`. */
export function fenceArgs(info: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const w of info.trim().split(/\s+/).filter(Boolean)) {
    const at = w.indexOf('=');
    if (at > 0) out[w.slice(0, at)] = w.slice(at + 1);
    else out[w] = 'true';
  }
  return out;
}

/** A body cut at the blocks of the fences named: prose and blocks, in order, the blank prose between them dropped. */
export function fencedParts(body: string, fences: readonly string[]): BodyPart[] {
  const out: BodyPart[] = [];
  const count = new Map<string, number>();
  let at = 0;
  const push = (t: string) => t.trim() && out.push({ prose: t.trim() });
  for (const m of body.matchAll(/^```([\w-]+)([ \t][^\n]*)?\n([\s\S]*?)^```[ \t]*$/gm)) {
    const fence = m[1]!;
    if (!fences.includes(fence)) continue;
    push(body.slice(at, m.index));
    const k = count.get(fence) ?? 0;
    count.set(fence, k + 1);
    out.push({ fence, args: fenceArgs(m[2] ?? ''), text: m[3]!.trim(), k });
    at = m.index! + m[0].length;
  }
  push(body.slice(at));
  return out;
}
