/**
 * What an action does to a device (decision 073, after cell-universe#62): every message, slot played, read or write is of
 * one impact, from none to a chance of bricking it, and whoever acts (the person, an agent) is allowed each impact
 * freely, after being asked, or not at all. A driver says the impact of what it documents; the person says it of what
 * they learned, a learned control being one of a blank device's; what nobody said is the impact of its kind.
 */

/** The impacts, least first: each takes in everything an impact below it may do. */
export const IMPACTS = ['read', 'trigger', 'toggle', 'parameter', 'persistent', 'destructive', 'transformative', 'experimental'] as const;
export type Impact = (typeof IMPACTS)[number];

/** Each impact in a line, as the person chooses among them. */
export const IMPACT_WORDS: Readonly<Record<Impact, { readonly label: string; readonly says: string }>> = {
  read: { label: 'Read', says: 'changes nothing and does nothing on the device: a list, a snapshot, what it sends heard' },
  trigger: { label: 'Trigger', says: 'changes nothing but is heard or seen: a one-shot played from a pad or a slot, a probe' },
  toggle: { label: 'Toggle', says: 'starts something until it is stopped: a note on until its note off' },
  parameter: { label: 'Parameter', says: 'sets a value the device forgets on a restart: a level, a cutoff, a program change' },
  persistent: { label: 'Persistent', says: 'writes what the device keeps across a restart: a setting saved, a sample added' },
  destructive: { label: 'Destructive', says: 'deletes or overwrites more than values: a sample, a patch or a project replaced, a project loaded over one playing' },
  transformative: { label: 'Transformative', says: 'turns the device into something else: a firmware update, another system flashed' },
  experimental: { label: 'Experimental', says: 'unverified or undocumented: may do anything, a bricked device included' },
};

export const impactRank = (e: Impact): number => IMPACTS.indexOf(e);
export const isImpact = (v: unknown): v is Impact => typeof v === 'string' && (IMPACTS as readonly string[]).includes(v);
/** The greater of impacts; `read` of none. */
export const mostOf = (impacts: Iterable<Impact>): Impact => {
  let top: Impact = 'read';
  for (const e of impacts) if (impactRank(e) > impactRank(top)) top = e;
  return top;
};

/**
 * A kind of message a driver names, with its impact and what it does in a line (decision 022's caution, generalised): a
 * message it matches is of that impact, whatever its kind would make it.
 */
export interface ImpactClass {
  readonly id: string;
  readonly impact: Impact;
  /** What happens, in a line, as a question asks it. */
  readonly says: string;
  readonly matches: (data: ArrayLike<number>) => boolean;
}

/** A message's impact by its kind alone: a note on or off toggles, a control or a program change sets a parameter; anything else is untried. */
export function kindImpact(data: ArrayLike<number>): Impact {
  const kind = (data[0] ?? 0) & 0xf0;
  if (kind === 0x80 || kind === 0x90) return 'toggle';
  if (kind === 0xb0 || kind === 0xc0) return 'parameter';
  return 'experimental';
}

/**
 * A message's impact: the greatest a class matching it says, else what its control says (a learned control's, as the
 * person classified it), else its kind's; with the classes that matched, for the question.
 */
export function messageImpact(
  data: ArrayLike<number>,
  classes: readonly ImpactClass[],
  control?: { readonly impact?: Impact },
): { readonly impact: Impact; readonly classes: readonly ImpactClass[] } {
  const hit = classes.filter((c) => c.matches(data));
  if (hit.length) return { impact: mostOf(hit.map((c) => c.impact)), classes: hit };
  return { impact: control?.impact ?? kindImpact(data), classes: [] };
}

/** Who acts on a device: the person, an agent, or a setup's limiter holding a value in its range (decision 169). */
export type Actor = 'person' | 'agent' | 'limit';

/** How far an actor may go: up to `free` without asking, up to `asked` after asking, nothing beyond. */
export interface Allowance {
  readonly free: Impact;
  readonly asked: Impact;
}

/**
 * The defaults: the person sets values freely and is asked before anything the device keeps or loses, the experimental
 * included, after being told what may happen (decision 022); an agent sets values freely, is asked before anything the
 * device keeps, and may not destroy, transform or experiment.
 */
export const ALLOWANCES: Readonly<Record<Actor, Allowance>> = {
  person: { free: 'parameter', asked: 'experimental' },
  agent: { free: 'parameter', asked: 'persistent' },
  // the limiter sets values and nothing more: it never saves, loads or overwrites, and is never asked (decision 169)
  limit: { free: 'parameter', asked: 'parameter' },
};

export type Verdict = 'do' | 'ask' | 'never';

/** What an allowance says of an impact; `asked` below `free` counts as `free`, and a read is always done. */
export function verdictOf(impact: Impact, allowance: Allowance): Verdict {
  const r = impactRank(impact);
  if (r === 0 || r <= impactRank(allowance.free)) return 'do';
  return r <= Math.max(impactRank(allowance.free), impactRank(allowance.asked)) ? 'ask' : 'never';
}
