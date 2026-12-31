// The library as relations (decision 034): every page's links as edges, keyed as the page keys them (`members`,
// `slots`, `device`, `source`), its body's wiki links as `mentions` (SilverBullet's linked mentions), a kept
// performance's voices as the devices and instruments it plays on (`voices`, decision 069), and the edges derived by
// rules from what pages say of themselves (a bundle laid out for a driver is `for` each device of that driver; an
// instrument for an engine a device's driver hosts is `for` that device). Everything the app shows of how pages belong
// together is a question asked of these edges, never a list kept by hand.
import { documentOf, driverFor } from '../devices';
import { isPerformancePage, performanceOf, voicePage } from '../perform/performance';
import { auditionedBy } from '../format/audition';
import { draftedBy } from '../format/draft';
import { tierPageOf } from '../devices/tier-text';
import { isItem, linksOf, type Library, type LibraryPage, wikiLinks } from '../format/library';

/** One page pointing at another, under a key. `derived` marks an edge a rule made, not a link written on the page. */
export interface Edge {
  readonly from: string;
  readonly key: string;
  readonly to: string;
  readonly derived?: boolean;
}

/** A rule that derives edges: for a pair of pages, whether the first is related to the second under its key. */
export interface Rule {
  readonly key: string;
  readonly from: (page: LibraryPage) => boolean;
  readonly to: (page: LibraryPage) => boolean;
  readonly holds: (from: LibraryPage, to: LibraryPage) => boolean;
}

export const RULES: readonly Rule[] = [
  {
    // a bundle laid out for a driver (`circuit-tracks/pack`) is for each device of that driver
    key: 'for',
    from: (p) => p.kind === 'bundle' && !!p.layout && p.device === undefined,
    to: (p) => p.kind === 'device',
    holds: (b, d) => b.kind === 'bundle' && d.kind === 'device' && !!b.layout?.startsWith(`${d.driver}/`),
  },
  {
    // an instrument for an engine a device's driver hosts is for that device
    key: 'for',
    from: (p) => isItem(p) && p.kind === 'instrument' && !!p.engine,
    to: (p) => p.kind === 'device',
    holds: (i, d) => isItem(i) && d.kind === 'device' && !!i.engine && (driverFor(d)?.engines ?? []).includes(i.engine),
  },
  {
    // a driver's document kept (decision 087) is for each device of that driver
    key: 'for',
    from: (p) => !!documentOf(p),
    to: (p) => p.kind === 'device',
    holds: (x, d) => d.kind === 'device' && documentOf(x)?.driver === d.driver,
  },
];

/** The pages a page's body names in wiki links, each once. */
export function mentionsOf(page: LibraryPage): string[] {
  return [...new Set(wikiLinks(page.body).map((l) => l.page))];
}

/** Every edge of a library: its pages' links, their bodies' mentions, and what the rules derive; only between pages it has. */
export function edgesOf(library: Library, rules: readonly Rule[] = RULES): Edge[] {
  const out: Edge[] = [];
  const seen = new Set<string>();
  const add = (e: Edge) => {
    const id = `${e.from}\u0000${e.key}\u0000${e.to}`;
    if (e.from === e.to || seen.has(id) || !library.pages.has(e.to)) return;
    seen.add(id);
    out.push(e);
  };
  const pages = [...library.pages.values()];
  const chainMeta = (n: string) => {
    const c = library.pages.get(n);
    return c?.kind === 'chain' ? c.meta : undefined;
  };
  for (const p of pages) {
    // (a kept performance's `source` is the score it performs: owned by it, shown under it, #272)
    const performs = isPerformancePage(p);
    // (an audition's page stands under the page it auditions, decision 210)
    const auditions = auditionedBy(p);
    if (auditions !== undefined) add({ from: p.name, key: 'auditions', to: auditions, derived: true });
    // (a draft's page likewise, under the page it is a draft of, decision 211)
    const drafts = draftedBy(p);
    if (drafts !== undefined) add({ from: p.name, key: 'drafts', to: drafts, derived: true });
    // (a device's page kept as text, under its device, decision 221)
    const lays = tierPageOf(p, (n) => library.pages.get(n));
    if (lays) add({ from: p.name, key: 'lays out', to: lays.device, derived: true });
    for (const l of linksOf(p)) if (l.page !== auditions && l.page !== drafts) add({ from: p.name, key: performs && l.key === 'source' ? 'performs' : l.key, to: l.page });
    for (const m of mentionsOf(p)) add({ from: p.name, key: 'mentions', to: m });
    // a kept performance plays on the devices and instruments its voices are (decision 069): derived from its parameters
    if (performs)
      for (const v of performanceOf(p.meta, chainMeta).voicings) {
        const to = voicePage(v.to);
        if (to) add({ from: p.name, key: 'voices', to, derived: true });
      }
  }
  for (const r of rules) {
    const tos = pages.filter(r.to);
    for (const f of pages) if (r.from(f)) for (const t of tos) if (r.holds(f, t)) add({ from: f.name, key: r.key, to: t.name, derived: true });
  }
  return out;
}

/** Edges by the page they leave and the page they reach, asked often. */
export interface Relations {
  readonly edges: readonly Edge[];
  readonly from: (page: string) => readonly Edge[];
  readonly to: (page: string) => readonly Edge[];
}

export function relationsOf(library: Library, rules: readonly Rule[] = RULES): Relations {
  const edges = edgesOf(library, rules);
  const out = new Map<string, Edge[]>();
  const inn = new Map<string, Edge[]>();
  for (const e of edges) {
    out.set(e.from, [...(out.get(e.from) ?? []), e]);
    inn.set(e.to, [...(inn.get(e.to) ?? []), e]);
  }
  return { edges, from: (p) => out.get(p) ?? [], to: (p) => inn.get(p) ?? [] };
}
