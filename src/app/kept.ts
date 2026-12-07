// What this browser keeps between visits (decision 050's "the machine's"): one place for the keys and for the guard a
// private window or blocked storage needs, where everything then lasts only this visit. Each key is `cell-universe.`
// and a name; a value is text as it is, or JSON.

const PREFIX = 'cell-universe.';

/** The storage key of a name kept in this browser. */
export const keptKey = (name: string): string => PREFIX + name;

/** The text kept under a name (or under the raw key it was kept by before), or undefined when there is none or storage is refused. */
export function keptText(name: string, formerly?: string): string | undefined {
  try {
    const s = globalThis.localStorage;
    return s?.getItem(keptKey(name)) ?? (formerly ? s?.getItem(formerly) : undefined) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Text kept under a name; undefined forgets it. Refused storage keeps it for this visit, silently. */
export function keepText(name: string, value: string | undefined): void {
  try {
    if (value === undefined) globalThis.localStorage?.removeItem(keptKey(name));
    else globalThis.localStorage?.setItem(keptKey(name), value);
  } catch {
    // a private window or blocked storage: kept for this visit
  }
}

/** The JSON kept under a name, parsed, or undefined when there is none, it doesn't parse, or storage is refused. */
export function keptJson(name: string): unknown {
  const text = keptText(name);
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** A plain object kept under a name, or `{}`. */
export function keptRecord(name: string): Record<string, unknown> {
  const v = keptJson(name);
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** A value kept under a name as JSON; undefined forgets it. */
export function keepJson(name: string, value: unknown): void {
  keepText(name, value === undefined ? undefined : JSON.stringify(value));
}

/** The impact classes the person said never to be asked about again (decision 022), one list in this browser for the remote control and a sequence alike. */
const UNASKED = 'remote-control.unasked';
export const unasked = (): string[] => {
  const v = keptJson(UNASKED);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
};
export const keepUnasked = (ids: readonly string[]): void => (ids.length ? keepJson(UNASKED, ids) : keepText(UNASKED, undefined));
