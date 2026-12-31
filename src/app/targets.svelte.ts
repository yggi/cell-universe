// Where notes are heard (decisions 052 and 068): every target the providers declare now, each said by what it is and what
// it belongs to: a device's voice (a synth on its channel, a group of pads, a track that passes notes on), an instrument
// of cells' rendered in its worker, or this browser's synth. The rendered ones are heard through the app's one output
// (decision 046), which a device's "Play through it" chooses; a device's own voices are heard from the device. The last
// target chosen for pitches and for drums is kept in this browser, so a score is heard where it was last.
import { BROWSER_SYNTH_ENGINE, engineHold, hostWords, LOCAL_DRIVER, type DeviceVoice } from '../core';
import type { DeviceKnob } from '../core/perform/device-knobs';
import { keepJson, keptJson } from './kept';

export interface AuditionTarget {
  readonly id: string;
  /** Its own name: `Synth 1`, `Group A`, `Bass (cells)`. */
  readonly label: string;
  /** What it belongs to, a heading where targets are chosen: a device's title, or `This computer` for its engines' voices. */
  readonly group: string;
  /** The device page it is a voice of. */
  readonly device?: string;
  /** The engine whose voice it is, where this computer renders it (decision 149): `cells`, `browser-synth`. */
  readonly engine?: string;
  /** How it is heard: sent to a device, rendered by cells, or played by this browser's synth. */
  readonly kind: 'midi' | 'cells' | 'browser';
  /** What it plays: pitches, drums on their keys, or notes passed on to other gear. */
  readonly role: 'pitched' | 'drums' | 'passed';
  /** A line on what it is, shown where it is chosen. */
  readonly about?: string;
  /** Where its notes are sent (a device's guarded sender), while it can be reached. */
  readonly output?: () => { send(data: number[], at?: number): void } | undefined;
  /** Its channel, 1–16. */
  readonly channel?: number;
  /** A device's voice: where its drums go. */
  readonly voice?: DeviceVoice;
  /** A device's voice's knobs: its driver's sound parameters on its part, its patch first, and the controls learned on its channel (decisions 117 and 119). */
  readonly knobs?: readonly DeviceKnob[];
  /**
   * Sends a device's voice its knobs' messages as far as the person's allowance goes, asking first where it says to
   * (decision 073), `context` opening the question; whether they went.
   */
  readonly control?: (messages: readonly number[][], context: string) => Promise<boolean>;
  /**
   * Asks for messages a score sends a device's voice as it plays (decision 132), as `control` would, sending nothing
   * yet; once allowed, `controlOutput` sends them as the person's.
   */
  readonly allow?: (messages: readonly number[][], context: string) => Promise<boolean>;
  readonly controlOutput?: () => { send(data: number[], at?: number): void } | undefined;
  /** An instrument of cells': the text of the page that takes it. */
  readonly cells?: () => Promise<string>;
  /** The page it is (an instrument's), so a picker links to it. */
  readonly page?: string;
  /** Its channel has no instrument of its own now and plays another's: heard where a play names it, not offered (decision 219). */
  readonly shares?: true;
  /** Words it is chosen by (its page's tags: `bass`, `pad`, `drums`), so a picker filters by them. */
  readonly tags?: readonly string[];
}

/** This browser's synth: a triangle for pitches, noise for General MIDI's drums, through the app's one output. */
export const BROWSER: AuditionTarget = {
  id: 'browser',
  label: 'Synth',
  group: hostWords(),
  engine: BROWSER_SYNTH_ENGINE.id,
  kind: 'browser',
  role: 'pitched',
  about: 'A plain sound in the browser, a burst of noise for each drum; heard through the output chosen in Settings.',
};

/** This computer's own voices: those of the engines it implements (decisions 149 and 155), cells' instruments and its synth. */
export const hostVoices = (list: readonly AuditionTarget[] = targets()): readonly AuditionTarget[] =>
  list.filter((t) => !!t.engine && engineHold(LOCAL_DRIVER, t.engine) === 'implementation');

/** Whether a target takes a drum score: a kit of cells' or a device's drums. */
export const takesDrums = (t: AuditionTarget): boolean => t.role === 'drums';

let source: () => readonly AuditionTarget[] = () => [];
/** Where the targets come from: the providers', set once by the shell (contrib/index.ts). */
export const declareTargets = (f: () => readonly AuditionTarget[]): void => {
  source = f;
};
/** Every target declared now. */
export const targets = (): readonly AuditionTarget[] => source();

/** The targets offered where one is chosen: those with a sound of their own, and the one chosen already. */
export const offered = (list: readonly AuditionTarget[], now?: string): readonly AuditionTarget[] => list.filter((t) => !t.shares || t.id === now);

/** The targets by what they belong to, in the order declared. */
export function grouped(list: readonly AuditionTarget[]): { readonly group: string; readonly targets: readonly AuditionTarget[] }[] {
  const out: { group: string; targets: AuditionTarget[] }[] = [];
  for (const t of list) {
    const g = out.find((x) => x.group === t.group);
    if (g) g.targets.push(t);
    else out.push({ group: t.group, targets: [t] });
  }
  return out;
}

const KEPT = 'targets.chosen';

class Chosen {
  #by = $state<Record<string, string>>(
    (() => {
      const v = keptJson(KEPT);
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {};
    })(),
  );

  /** The target last chosen for drums or for pitches, where it is still declared; else the first that fits. */
  for(drums: boolean, list: readonly AuditionTarget[] = targets()): AuditionTarget | undefined {
    const fits = list.filter((t) => takesDrums(t) === drums && t.role !== 'passed');
    const kept = this.#by[drums ? 'drums' : 'pitched'];
    return fits.find((t) => t.id === kept) ?? fits.find((t) => t.kind !== 'browser') ?? fits[0] ?? list[0];
  }

  choose(t: AuditionTarget): void {
    this.#by = { ...this.#by, [takesDrums(t) ? 'drums' : 'pitched']: t.id };
    keepJson(KEPT, this.#by);
  }
}

export const chosen = new Chosen();
