// A microcell device's bare pins on one page (decision 195): how they stand asked for while the page is shown, what each
// plays read with its controls' values and routes, the instrument of each channel read with its knobs and drums, and
// each change sent as it is made: a control by NRPN on the configuration port, a pin's pressure to a knob as a route,
// set and kept on the device. A parameter's impact (decision 073): heard at once, set back as easily.
import {
  AS_CHANNEL_1,
  fromWire,
  inputsNow,
  knobRoute,
  piecePlaying,
  pinsOf,
  pressureTo,
  programControlsOf,
  readRoutes,
  readValues,
  setRoute,
  toWire,
  type DevicePage,
  type InputsNow,
  type Manifest,
  type ManifestControl,
  type ManifestRoute,
  type PiecePlaying,
  type Pin,
} from '../../../core';
import { devices } from '../../devices.svelte';
import { verdictFor } from '../../impacts.svelte';
import { notify } from '../../notify.svelte';
import { channelsSet } from '../channels';
import { manifestOf } from './program.svelte';

/** Between two looks at how the pins stand, and at everything else, in ms. */
const LIVE_MS = 60;
const REST_MS = 2000;
/** How long what was just set here stands before the device's own word is taken again. */
const SETTLE_MS = 700;

export interface PinsState {
  readonly now?: InputsNow;
  readonly values?: ReadonlyMap<number, number>;
  readonly routes?: readonly (ManifestRoute | null)[];
  /** What each channel plays, for those a pin plays or that have an instrument of their own. */
  readonly playing?: ReadonlyMap<number, PiecePlaying>;
  /** Why it could not be read. */
  readonly problem?: string;
}

class Pins {
  #all = $state.raw<Readonly<Record<string, PinsState>>>({});
  #setAt = 0;
  #again = false;

  of(page: { readonly name: string }): PinsState {
    return this.#all[page.name] ?? {};
  }
  #put(name: string, s: PinsState): void {
    this.#all = { ...this.#all, [name]: { ...this.#all[name], ...s } };
  }

  /** A control's value in its own units; its default until it was read. */
  value(page: DevicePage, c: ManifestControl): number {
    const w = this.of(page).values?.get(c.nrpn!);
    return w === undefined ? c.def : fromWire(c, w);
  }
  #named(page: DevicePage, id: string): number | undefined {
    const c = manifestOf(page)?.controls.find((x) => x.id === id);
    return c && this.value(page, c);
  }
  /** The channel a pin plays: its own, or the pins'. */
  channelOf(page: DevicePage, pin: Pin): number {
    return this.value(page, pin.channel) || (this.#named(page, 'pins.channel') ?? 1);
  }
  /** The channels with an instrument of their own, channel 1 always. */
  channels(page: DevicePage): number[] {
    const m = manifestOf(page);
    return m
      ? [...programControlsOf(m)]
          .filter(([n, c]) => n === 1 || this.value(page, c) < AS_CHANNEL_1)
          .map(([n]) => n)
          .sort((a, b) => a - b)
      : [];
  }

  /** Everything but how the pins stand read again. */
  async #look(page: DevicePage, m: Manifest): Promise<void> {
    const at = performance.now();
    const got = await devices.withLink(page, async (link) => {
      const values = await readValues(link);
      const routes = await readRoutes(link, m);
      if (!values || !routes) throw new Error('its settings did not come');
      // (what was set here meanwhile stands)
      if (this.#setAt < at) this.#put(page.name, { values, routes, problem: '' });
      const playing = new Map<number, PiecePlaying>();
      for (const channel of new Set([...this.channels(page), ...pinsOf(m).map((p) => this.channelOf(page, p))])) {
        const said = await piecePlaying(link, 1000, channel);
        if (typeof said !== 'string') playing.set(channel, said);
      }
      return { playing };
    });
    if (typeof got !== 'string') this.#put(page.name, { playing: got.playing });
  }

  /** The pins followed while a page shows them; stopped by what it returns. */
  watch(page: DevicePage): () => void {
    let live = true;
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    void (async () => {
      let looked = -Infinity;
      while (live) {
        const m = manifestOf(page);
        if (document.hidden || !m) {
          await pause(500);
          continue;
        }
        try {
          const t = performance.now();
          if ((this.#again || t - looked > REST_MS) && t - this.#setAt > SETTLE_MS) {
            this.#again = false;
            looked = t;
            await this.#look(page, m);
          }
          const now = await devices.withLink(page, async (link) => ({ now: await inputsNow(link) }));
          if (!live) return;
          if (typeof now === 'string') throw new Error(now);
          if (!now.now) throw new Error('it does not say how its pins stand');
          this.#put(page.name, { now: now.now, problem: '' });
          await pause(LIVE_MS);
        } catch (e) {
          if (live) this.#put(page.name, { problem: e instanceof Error ? e.message : String(e) });
          await pause(1000);
        }
      }
    })();
    return () => void (live = false);
  }

  /** A control set, by NRPN on the configuration port; false where it was not sent. */
  set(page: DevicePage, c: ManifestControl, v: number): boolean {
    const m = manifestOf(page);
    const part = m?.engines.some((e) => e.id === c.scope) ? c.scope : 'device';
    const status = 0xb0 | ((channelsSet(page)[part] ?? 1) - 1);
    const w = toWire(c, v);
    const sent = [
      [status, 99, c.nrpn! >> 7],
      [status, 98, c.nrpn! & 0x7f],
      [status, 6, w >> 7],
      [status, 38, w & 0x7f],
    ].every((data) => devices.play(page, data));
    if (!sent) notify('Not sent: a change here is past what Settings → Acting on devices allows without asking.', 'warn');
    else {
      this.#setAt = performance.now();
      this.#again = true;
      const { values } = this.of(page);
      if (values) this.#put(page.name, { values: new Map(values).set(c.nrpn!, w) });
    }
    return sent;
  }
  setNamed(page: DevicePage, id: string, v: number): boolean {
    const c = manifestOf(page)?.controls.find((x) => x.id === id);
    return !!c && this.set(page, c, v);
  }

  /** A pin's channel, its pressure's route with it. */
  async setChannel(page: DevicePage, pin: Pin, channel: number): Promise<void> {
    const had = knobRoute(this.of(page).routes ?? [], pin);
    if (!this.set(page, pin.channel, channel) || !had) return;
    // (the instrument there has knobs of its own: the pressure moves the one in the same place)
    await this.#route(page, had.index, { ...had.route, channel });
  }

  /** A pin's pressure to a knob of its channel's instrument, or to none. */
  async setKnob(page: DevicePage, pin: Pin, knob: number | null): Promise<void> {
    const { routes = [], playing } = this.of(page);
    const had = knobRoute(routes, pin);
    if (knob === null) {
      if (had) await this.#route(page, had.index, null);
      return;
    }
    const channel = this.channelOf(page, pin);
    const from = (playing?.get(channel)?.knobs[knob]?.value ?? 0) / 16383;
    await this.#route(page, had?.index ?? routes.length, pressureTo(pin, channel, knob, from));
  }
  async #route(page: DevicePage, index: number, route: ManifestRoute | null): Promise<void> {
    const m = manifestOf(page);
    if (!m) return;
    if (verdictFor('person', 'parameter') !== 'do') {
      notify('Not sent: a change here is past what Settings → Acting on devices allows without asking.', 'warn');
      return;
    }
    this.#setAt = performance.now();
    const why = await devices.withLink(page, async (link) => ({ why: await setRoute(link, m, index, route) }));
    const problem = typeof why === 'string' ? why : why.why;
    this.#setAt = performance.now();
    this.#again = true;
    if (problem) {
      notify(`${page.title}: its pressure was not routed, ${problem}.`, 'error');
      return;
    }
    const routes = [...(this.of(page).routes ?? [])];
    routes.splice(index, 1, ...(route ? [route] : []));
    this.#put(page.name, { routes });
  }
}

export const pins = new Pins();
