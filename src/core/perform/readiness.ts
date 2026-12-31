/**
 * Whether an instrument can be played from its page (decision 123): its preconditions as lines, each with a verdict on
 * decision 089's wheel and the fixes the page offers for it, the same lines whatever plays it; once every line is clear
 * it plays. A device whose parts load a page (the Circuit Tracks' synths) is read here as one shape: MIDI connected,
 * the device plugged in, a part holding the page, notes allowed to it. Pure: what is known comes in, lines go out.
 */
import type { Verdict } from '../devices/impacts';

/** A fix a line offers: an id its page runs, and its label. */
export interface ReadyFix {
  readonly id: string;
  readonly label: string;
}

/** One precondition as it stands: clear (it holds), look (one step away) or warn (not here). */
export interface ReadyLine {
  readonly verdict: 'clear' | 'look' | 'warn';
  readonly says: string;
  readonly fixes?: readonly ReadyFix[];
}

/** Whether every line holds: it plays. */
export const isReady = (lines: readonly ReadyLine[]): boolean => lines.every((l) => l.verdict === 'clear');

/** A part of a device that loads a page: its label, its channel, what it plays, and whether that is the page. */
export interface LoadablePart {
  readonly label: string;
  readonly channel: number;
  /** What it plays, by name, where known. */
  readonly playing?: string;
  /** Its memory read or loaded here: what it plays is known. */
  readonly known: boolean;
  /** It holds the page (loaded from it, or read and found to be it). */
  readonly holds: boolean;
  /** Changed since: by an editor, or a knob on the device. */
  readonly edited?: boolean;
}

/** What is known of a device a page is loaded into, to play it. */
export interface LoadableState {
  /** The device's kind, in words (`Circuit Tracks`), for when none is plugged in. */
  readonly kind: string;
  /** MIDI is open in this browser. */
  readonly midi: boolean;
  /** The device plugged in, by its title; none where it isn't. */
  readonly device?: string;
  /** What to say where it isn't, for one that is never found by its ports (decision 213); to plug it in where absent. */
  readonly away?: string;
  readonly parts: readonly LoadablePart[];
  /** What the person's allowance says of a note played on it (decision 073). */
  readonly notes: Verdict;
  /** The person said yes to notes on it this visit. */
  readonly asked?: boolean;
}

/** The fixes' ids: MIDI connected, a part's memory read, the page loaded into a part (`load:<index>`), notes allowed. */
export const FIX_CONNECT = 'connect-midi';
export const FIX_READ = 'read';
export const FIX_ALLOW = 'allow-notes';
export const fixLoad = (part: number): string => `load:${part}`;
/** A `load:<index>` fix's part, else undefined. */
export const loadOf = (id: string): number | undefined => (/^load:(\d+)$/.exec(id) ? Number(id.slice(5)) : undefined);

/** A page loaded into a device's part, as lines, and the part it plays on once they are clear (the first that holds it). */
export function loadableReadiness(s: LoadableState): { readonly lines: readonly ReadyLine[]; readonly part?: number } {
  if (!s.midi)
    return { lines: [{ verdict: 'warn', says: `MIDI isn’t open in this browser: the ${s.kind} is played over it.`, fixes: [{ id: FIX_CONNECT, label: 'Connect MIDI' }] }] };
  if (!s.device) return { lines: [{ verdict: 'warn', says: s.away ?? `Connect the ${s.kind}: it plays this, not this computer. Plug it in over USB; it is found as it comes.` }] };
  const lines: ReadyLine[] = [];
  const part = s.parts.findIndex((p) => p.holds);
  if (part < 0) {
    const what = s.parts.map((p) => `${p.label} plays ${p.known ? (p.playing ? `“${p.playing}”` : 'a patch') : 'what isn’t read yet'}`).join(', ');
    lines.push({
      verdict: 'look',
      says: `Not loaded on ${s.device}: ${what}.`,
      fixes: [
        ...s.parts.map((p, i) => ({ id: fixLoad(i), label: `Load into ${p.label}` })),
        ...(s.parts.some((p) => !p.known) ? [{ id: FIX_READ, label: 'Read what they play' }] : []),
      ],
    });
  } else {
    const p = s.parts[part]!;
    lines.push({ verdict: 'clear', says: `In ${p.label} of ${s.device}, on channel ${p.channel}${p.edited ? ', edited since it was loaded' : ''}.` });
  }
  if (s.notes === 'never') lines.push({ verdict: 'warn', says: 'Playing notes on it is past what Settings → Acting on devices allows you.' });
  else if (s.notes === 'ask' && !s.asked) lines.push({ verdict: 'look', says: 'Notes on it are asked for first.', fixes: [{ id: FIX_ALLOW, label: 'Allow this visit' }] });
  return part < 0 ? { lines } : { lines, part };
}

/** The fix of a setup line: the app run on the setup a performance names. */
export const FIX_SETUP = 'run-setup';

/**
 * A performance that names its setup (decision 129): clear while the app runs on it, else one step away, the app run on
 * it the fix; null where it names none, and any setup the app runs on will do.
 */
export function setupReadiness(needs: { readonly name: string; readonly title: string } | undefined, runsOn: string | undefined): ReadyLine | null {
  if (!needs) return null;
  if (runsOn === needs.name) return { verdict: 'clear', says: `The app runs on ${needs.title}, the setup it is performed with.` };
  return {
    verdict: 'look',
    says: `It is performed with ${needs.title}: its controls, clock and patch are that setup's.`,
    fixes: [{ id: FIX_SETUP, label: `Run the app on ${needs.title}` }],
  };
}
