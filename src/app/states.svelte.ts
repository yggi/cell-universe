// Each device's state for this visit (decision 074, cell-universe#62 step 2): its driver's parameters, each known as
// last heard from it, sent to it from here or said by the person, else unknown. One place follows the wire, the MIDI
// log's tap (decision 027), both ways, so a value sent by the remote control, the mixer, a sequence or an agent and one
// the device sends are all known the same way; the views draw from it. Ephemeral: nothing here is written; it lasts
// only when the person keeps it as a snapshot, a preset or a scene.
import { SvelteMap } from 'svelte/reactivity';
import { UNKNOWN_STATE, assign, driverFor, follow, type DevicePage, type DeviceParameter, type ParameterState, type Provenance } from '../core';
import type { Tapped } from '../web/local/midi';
import { devices } from './devices.svelte';
import { channelsSet } from './drivers/channels';
import { notify } from './notify.svelte';

/** How long a device's state stays still before what it knows is kept in its history (decision 087). */
export const SETTLE_MS = 30_000;

const now = () => new Date().toISOString();

/** A device page's parameters, as its driver declares them; none for a driver that declares none. */
export const parametersOf = (page: Pick<DevicePage, 'driver'>): readonly DeviceParameter[] => driverFor(page)?.parameters ?? [];

class States {
  #states = new SvelteMap<string, ParameterState>();
  #settling = new Map<string, ReturnType<typeof setTimeout>>();

  constructor() {
    // a snapshot keeps what is known, not what is assumed (decision 087)
    devices.knownOf = (page) => Object.fromEntries(Object.entries(this.of(page).values).flatMap(([id, k]) => (k.how === 'assumed' ? [] : [[id, k.value] as const])));
    devices.readAs = (page, values) => this.know(page, values, 'read');
    // follow the wire whenever MIDI is connected, again on a reconnection
    $effect.root(() => {
      $effect(() => {
        const midi = devices.midi;
        return midi ? midi.tap((m) => this.#take(m)) : undefined;
      });
    });
  }

  of(page: Pick<DevicePage, 'name'>): ParameterState {
    return this.#states.get(page.name) ?? UNKNOWN_STATE;
  }

  /** Values known another way than the wire shows them: a patch read or loaded whole by SysEx, which the tap doesn't parse, or the person's word. */
  know(page: DevicePage, values: Readonly<Record<string, number>>, how: Provenance): void {
    this.#states.set(page.name, assign(this.of(page), parametersOf(page), values, how, now()));
    this.#settle(page);
  }

  /** What a read of the device gave back as the messages that set it (a remote control's recall, decision 021), known as read. */
  read(page: DevicePage, messages: readonly (readonly number[])[]): void {
    const parameters = parametersOf(page);
    if (!parameters.length || !messages.length) return;
    const channels = channelsSet(page);
    const at = now();
    const was = this.of(page);
    const next = messages.reduce((s, m) => follow(s, parameters, m, channels, 'read', at), was);
    if (next === was) return;
    this.#states.set(page.name, next);
    this.#settle(page);
  }

  /** What messages told of a device let go (its channel was another's): known once heard or sent again. What its menus set stays. */
  forget(page: DevicePage): void {
    const menus = new Set(parametersOf(page).flatMap((p) => (p.address.kind === 'menu' ? [p.id] : [])));
    const state = this.#states.get(page.name);
    if (state) this.#states.set(page.name, { ...state, values: Object.fromEntries(Object.entries(state.values).filter(([id]) => menus.has(id))) });
  }

  /** A message over the wire folded into its device's state: heard where the device sent it, sent where the app did. */
  #take(m: Tapped): void {
    const found = devices.foundAt(m.dir, m.id);
    const page = found && devices.pageFor(found);
    if (!page) return;
    const parameters = parametersOf(page);
    if (!parameters.length) return;
    const was = this.of(page);
    const next = follow(was, parameters, m.data, channelsSet(page), m.dir === 'rx' ? 'heard' : 'sent', now());
    if (next === was) return;
    this.#states.set(page.name, next);
    this.#settle(page);
  }

  /**
   * Once a device's state has stayed still for `SETTLE_MS`, what it knows is kept in its history: the last snapshot's
   * `until` moved where nothing changed, else a new span with its slots as last kept (decision 087).
   */
  #settle(page: DevicePage): void {
    clearTimeout(this.#settling.get(page.name));
    this.#settling.set(
      page.name,
      setTimeout(() => {
        this.#settling.delete(page.name);
        if (!devices.online(page)) return;
        devices
          .keep(page, { facts: [], held: [], placements: [], problems: [] }, undefined, { part: true })
          .catch((e: unknown) => notify(`${page.title}'s state could not be kept in its history: ${e instanceof Error ? e.message : String(e)}`, 'error'));
      }, SETTLE_MS),
    );
  }
}

export const states = new States();
