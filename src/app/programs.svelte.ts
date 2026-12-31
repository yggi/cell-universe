// A program loaded on a device, one way for every driver (decision 153): its driver's program parameters (core's
// `programsOf`), drawn the same on every device's Play page and its remote control. Before one that loses
// something, the person is warned (a warning they may turn off for that device's program, kept in this browser) and
// offered to keep what plays first: its driver's own way where its app half registers one (the Circuit Tracks' synth
// patch kept as an instrument page), else what the state knows of the parts it resets kept as a preset (decision 145).
// The impact gate (decision 073) judges it as it judges every message.
import { IMPACT_WORDS, driverFor, programMessages, programWarning, programWords, programsOf, recalledWith, type Actor, type DevicePage, type ProgramSelect } from '../core';
import { channelsSet } from './drivers/channels';
import { knownOn, keepPreset } from './drivers/presets';
import { devices } from './devices.svelte';
import { dialogs } from './dialogs.svelte';
import { verdictFor } from './impacts.svelte';
import { keepJson, keptJson } from './kept';
import { notify } from './notify.svelte';
import { parametersOf } from './states.svelte';

/** How a driver keeps what a program would load over, before it does: what it offers in words, or none where it can't. */
export interface ProgramKeeper {
  /** What keeping first would keep, in a few words ("Synth 1's patch, as an instrument page"), or none where it can't here. */
  offers(page: DevicePage, select: ProgramSelect): string | undefined;
  /** Kept; whether it went through. */
  keep(page: DevicePage, select: ProgramSelect): Promise<boolean>;
}

const keepers = new Map<string, ProgramKeeper>();

/** A driver's own way to keep what a program loads over (its app half's, decision 153). */
export const registerProgramKeeper = (driver: string, keeper: ProgramKeeper): void => void keepers.set(driver, keeper);

/** The parts a program's recall resets, its own first. */
const partsOf = (page: DevicePage, select: ProgramSelect): string[] => [
  ...new Set([select.part, ...recalledWith(select, parametersOf(page)).flatMap((p) => (p.address.kind === 'menu' ? [] : [p.address.part]))]),
];

/** Any driver's way: what the state knows of the parts it resets, kept as a preset. */
const presetKeeper: ProgramKeeper = {
  offers(page, select) {
    const n = knownOn(page, partsOf(page, select));
    return n ? `the ${n} known value${n === 1 ? '' : 's'} it resets, as a preset` : undefined;
  },
  keep: async (page, select) => !!(await keepPreset(page, partsOf(page, select), `${page.title} before ${select.label}`)),
};

/** What keeping first offers for a program here: its driver's way, else a preset, else none. */
function keeperFor(page: DevicePage, select: ProgramSelect): { readonly keeper: ProgramKeeper; readonly offers: string } | undefined {
  for (const k of [keepers.get(page.driver), presetKeeper]) {
    const offers = k?.offers(page, select);
    if (k && offers) return { keeper: k, offers };
  }
  return undefined;
}

const QUIET = 'programs.unwarned';
const quietKey = (page: Pick<DevicePage, 'name'>, select: Pick<ProgramSelect, 'id'>) => `${page.name}#${select.id}`;

class Programs {
  /** The warnings turned off, by device page and program (`page#program`), kept in this browser. */
  quiet = $state<string[]>(
    ((): string[] => {
      const v = keptJson(QUIET);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    })(),
  );

  /** A device's programs, on its parts' channels as set. */
  of(page: DevicePage): ProgramSelect[] {
    const d = driverFor(page);
    return d ? programsOf(d.parameters ?? [], channelsSet(page)) : [];
  }

  warns(page: Pick<DevicePage, 'name'>, select: Pick<ProgramSelect, 'id'>): boolean {
    return !this.quiet.includes(quietKey(page, select));
  }

  /** A program's warning turned off or on again for a device. */
  setWarns(page: Pick<DevicePage, 'name'>, select: Pick<ProgramSelect, 'id'>, on: boolean): void {
    const k = quietKey(page, select);
    this.quiet = on ? this.quiet.filter((x) => x !== k) : [...new Set([...this.quiet, k])];
    keepJson(QUIET, this.quiet);
  }

  /**
   * A program loaded on a device as `by`'s: refused past the actor's allowance; else, unless turned off, warned with what
   * it loses and offered to keep what plays first (a question past the actor's free impacts is asked even with the
   * warning off); then sent. Whether it went out.
   */
  async load(page: DevicePage, select: ProgramSelect, value: number, by: Actor = 'person'): Promise<boolean> {
    // its bank first where it has one (decision 153's program change, as a setup's recall sends it)
    const messages = programMessages(select, value);
    const message = messages.at(-1)!;
    const { impact } = devices.impactOf(page, message);
    const verdict = verdictFor(by, impact);
    if (verdict === 'never') {
      notify(
        `Not sent to ${page.title}: ${IMPACT_WORDS[impact].label.toLowerCase()} is past what Settings → Acting on devices allows ${by === 'agent' ? 'an agent' : 'you'} here.`,
        'warn',
      );
      return false;
    }
    if (this.warns(page, select)) {
      const keep = keeperFor(page, select);
      const answer = await dialogs.choose({
        title: `Load ${select.label} ${programWords(select, value)} on ${page.title}?`,
        body: programWarning(select, value, page.title),
        choices: [
          ...(keep ? [{ id: 'keep', label: 'Keep first, then load', hint: `keeps ${keep.offers}` }] : []),
          { id: 'load', label: keep ? 'Load without keeping' : 'Load', hint: keep ? 'what plays now is lost unless the device saved it' : 'nothing here can keep what plays now' },
          {
            id: 'quiet',
            label: 'Load, and don’t warn again',
            hint: `for ${page.title}’s ${select.label}; turned on again under “Every program” on its Play page, or on its Programs page`,
          },
        ],
        value: keep ? 'keep' : 'load',
        confirm: 'Load',
        danger: impact !== 'parameter',
      });
      if (!answer) return false;
      if (answer === 'quiet') this.setWarns(page, select, false);
      if (answer === 'keep' && keep && !(await keep.keeper.keep(page, select))) {
        notify(`Not loaded: what ${page.title} plays could not be kept first.`, 'warn');
        return false;
      }
    } else if (verdict === 'ask' && !(await devices.allows(page, [message], by))) return false;
    const sent = messages.every((m) => devices.play(page, m, undefined, by, true));
    if (!sent) notify(`${select.label} not loaded: ${devices.takes(page) ? `no way to ${page.title} passes a program change` : devices.whyNot(page)}.`, 'warn');
    return sent;
  }
}

export const programs = new Programs();
