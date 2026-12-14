// The ranges of the setup the app runs on (decisions 168 and 169, #234), the loaded one (decision 096), its bases
// folded under it. A value outside a range is said once, with its range and where that comes from, and again only
// after it has come back. A range to limit is held while its setup's limits are on (a toggle kept in this browser,
// never on the page): clamped in the patch where a control passes through this computer, and where the device's own
// control moves it, its edge sent back by the limiter, an actor that may set values and nothing more. A limit is a
// limit: it never gives up; its notice offers to switch it off until the setup is let go of.
import {
  driverOf,
  edgeMessages,
  feedbackLimits,
  holds,
  nextSendAt,
  outside,
  outsideWords,
  rangesOf,
  StreamClamp,
  valueWords,
  type DevicePage,
  type DeviceParameter,
  type ParameterRange,
  type SetupPage,
} from '../../core';
import { channelsSet } from '../drivers/channels';
import { devices } from '../devices.svelte';
import { dialogs } from '../dialogs.svelte';
import { keepJson, keptJson } from '../kept';
import { notify } from '../notify.svelte';
import { patchbay } from '../patch.svelte';
import { session } from '../session.svelte';
import { setups } from '../setups.svelte';
import { states } from '../states.svelte';

const parametersOf = (device: string): readonly DeviceParameter[] => {
  const d = devices.pages().find((p) => p.name === device);
  return (d && driverOf(d.driver)?.parameters) ?? [];
};
const keyOf = (r: Pick<ParameterRange, 'device' | 'parameter'>) => `${r.device}:${r.parameter.id}`;

class Limits {
  /** The setups whose limits are held while the app runs on them, by name: kept in this browser alone (decision 169). */
  on = $state<readonly string[]>(((keptJson('limits.on') as string[] | undefined) ?? []).filter((x) => typeof x === 'string'));
  /** The setup whose limits are switched off until it is let go of, from a limit's notice. */
  paused = $state<string | undefined>(undefined);
  /** The values outside their ranges said already, by device and parameter. */
  #said = new Set<string>();
  #clamp = new StreamClamp();
  #last = new Map<string, number>();
  #due = new Map<string, ReturnType<typeof setTimeout>>();
  /** The setup a load's question was asked for, so it is asked once. */
  #asked: string | undefined;

  constructor() {
    // what passes through the patch to a device, clamped to the limits held on it
    patchbay.through = (to, data) => this.clamp(to, data);
    $effect.root(() => {
      // a device's own control moving a held value past its edge, heard: the edge sent back
      $effect(() => {
        const midi = devices.midi;
        return midi
          ? midi.tap((m) => {
              if (m.dir !== 'rx') return;
              const found = devices.foundAt(m.dir, m.id);
              const page = found && devices.pageFor(found);
              if (page) queueMicrotask(() => this.#check(page));
            })
          : undefined;
      });
      // the loaded setup's values outside their ranges, each said once until it returns
      $effect(() => this.#watch());
      // a setup let go of takes its pause with it; one loaded with its limits on asks once before bringing values in
      $effect(() => {
        const page = setups.loadedPage();
        if (this.paused && this.paused !== page?.name) this.paused = undefined;
        const held = this.held();
        if (page && held.length && this.#asked !== page.name) {
          this.#asked = page.name;
          void this.#bringIn(page, held);
        }
        if (!page) this.#asked = undefined;
      });
    });
  }

  /** Whether a setup's limits are held while the app runs on it. */
  isOn(name: string): boolean {
    return this.on.includes(name);
  }

  /** A setup's limits switched on or off, in this browser. */
  setOn(name: string, on: boolean): void {
    this.on = on ? [...new Set([...this.on, name])] : this.on.filter((n) => n !== name);
    keepJson('limits.on', this.on.length ? this.on : undefined);
    if (on && this.paused === name) this.paused = undefined;
    if (on) this.#asked = undefined;
  }

  /** The loaded setup's limits switched off until it is let go of (a limit's notice). */
  pause(): void {
    this.paused = setups.loadedPage()?.name;
  }

  /** Every range of a setup resolved, the feedback limits its routes put on its mixers first (decision 169), its own over them. */
  rangesOf(page: SetupPage): ParameterRange[] {
    const folded = setups.folded(page).setup;
    const derived = feedbackLimits(setups.graph(folded));
    return rangesOf([...derived, ...(folded.ranges ?? [])], (n) => session.library?.pages.get(n), parametersOf);
  }

  /** The feedback limits a setup's routes put on its mixers, each a parameter. */
  derived(page: SetupPage): ParameterRange[] {
    return rangesOf(feedbackLimits(setups.graph(setups.folded(page).setup)), (n) => session.library?.pages.get(n), parametersOf);
  }

  /** The setup whose limits are held now: the loaded one, its limits on and not paused. */
  holding(): SetupPage | undefined {
    const page = setups.loadedPage();
    return page && this.isOn(page.name) && this.paused !== page.name ? page : undefined;
  }

  /** The limits held now, each a parameter. */
  held(): ParameterRange[] {
    const page = this.holding();
    return page ? this.rangesOf(page).filter(holds) : [];
  }

  /** A message passing through this computer to a device, as the messages to send in its place (decision 169). */
  clamp(to: DevicePage, data: ArrayLike<number>): number[][] {
    const held = this.held();
    if (!held.some((r) => r.device === to.name)) return [Array.from(data)];
    return this.#clamp.clamp(to.name, data, parametersOf(to.name), channelsSet(to), held);
  }

  /** A device's held values as its state knows them, each heard past its edge sent back. */
  #check(page: DevicePage): void {
    for (const r of this.held()) {
      if (r.device !== page.name) continue;
      const known = states.of(page).values[r.parameter.id];
      if (!known || known.how !== 'heard') continue;
      const edge = (r.min !== undefined && known.value < r.min ? r.min : r.max !== undefined && known.value > r.max ? r.max : undefined) as number | undefined;
      if (edge !== undefined) this.#send(page, r, edge);
    }
  }

  /** The edge sent back within 100 ms, at most ten times a second a value; one waiting already sends the latest. */
  #send(page: DevicePage, r: ParameterRange, edge: number): void {
    const key = keyOf(r);
    if (this.#due.has(key)) return;
    const now = performance.now();
    const at = nextSendAt(this.#last.get(key), now);
    this.#due.set(
      key,
      setTimeout(() => {
        this.#due.delete(key);
        if (!this.held().some((x) => keyOf(x) === key)) return;
        this.#last.set(key, performance.now());
        for (const m of edgeMessages(r.parameter, edge, channelsSet(page))) if (!devices.play(page, m, undefined, 'limit')) return;
        const setup = this.holding();
        // the same notice again while it shows is one, counted (the notices' own rule): corrections summed up, never piled up
        notify(`${setup?.title ?? 'The setup'} holds ${page.title}’s ${r.parameter.name} at ${valueWords(r.parameter, edge)}.`, 'warn', {
          label: 'Switch off for now',
          run: () => this.pause(),
        });
      }, at - now),
    );
  }

  /** A setup loaded with values already past their limits: asked once before they are brought in; no switches its limits off for now. */
  async #bringIn(page: SetupPage, held: readonly ParameterRange[]): Promise<void> {
    const off = outside(held, (d) => states.of({ name: d }));
    if (!off.length) return;
    const yes = await dialogs.ask({
      title: `Bring ${off.length === 1 ? 'a value' : `${off.length} values`} into range?`,
      body: `${page.title} holds its limits, and ${off.length === 1 ? 'one is' : 'these are'} past them now. Each is set to its edge; no keeps them as they are and switches the limits off until the setup is let go of.`,
      list: off.map((o) => outsideWords(o, setups.title(o.range.device))),
      confirm: 'Bring them in',
    });
    if (!yes) return this.pause();
    for (const o of off) {
      const d = devices.pages().find((p) => p.name === o.range.device);
      if (d) for (const m of edgeMessages(o.range.parameter, o.edge, channelsSet(d))) devices.play(d, m, undefined, 'limit');
    }
  }

  /** The loaded setup's values outside their ranges, each said once until it returns; one held now is said by its limit. */
  #watch(): void {
    const page = setups.loadedPage();
    if (!page) return void this.#said.clear();
    const ranges = this.rangesOf(page);
    const held = new Set(this.held().map(keyOf));
    const off = outside(
      ranges.filter((r) => !held.has(keyOf(r))),
      (d) => states.of({ name: d }),
    );
    for (const o of off) if (!this.#said.has(keyOf(o.range))) notify(`${page.title}: ${outsideWords(o, setups.title(o.range.device))}`, 'warn');
    // what came back may be said again when it leaves next
    this.#said = new Set(off.map((o) => keyOf(o.range)));
  }
}

export const limits = new Limits();
