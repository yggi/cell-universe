// Each device's state for this visit (decision 074, cell-universe#62 step 2): its driver's parameters, each known as
// last heard from it, sent to it from here or said by the person, else unknown. One place follows the wire, the MIDI
// log's tap (decision 027), both ways, so a value sent by the remote control, the mixer, a sequence or an agent and one
// the device sends are all known the same way; the views draw from it. Ephemeral: nothing here is written; it lasts
// only when the person keeps it as a snapshot, a preset or a scene.
import { SvelteMap } from 'svelte/reactivity';
import { UNKNOWN_STATE, assign, driverOf, follow, type DevicePage, type DeviceParameter, type ParameterState } from '../core';
import type { Tapped } from '../web/local/midi';
import { devices } from './devices.svelte';
import { channelsSet } from './drivers/channels';

const now = () => new Date().toISOString();

/** A device page's parameters, as its driver declares them; none for a driver that declares none. */
export const parametersOf = (page: Pick<DevicePage, 'driver'>): readonly DeviceParameter[] => driverOf(page.driver)?.parameters ?? [];

class States {
  #states = new SvelteMap<string, ParameterState>();

  constructor() {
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

  /** Values the person says the device holds (a menu set on it, say), known as said. */
  say(page: DevicePage, values: Readonly<Record<string, number>>): void {
    this.#states.set(page.name, assign(this.of(page), parametersOf(page), values, 'said', now()));
  }

  /** Values read from the device, known as read. */
  read(page: DevicePage, values: Readonly<Record<string, number>>): void {
    this.#states.set(page.name, assign(this.of(page), parametersOf(page), values, 'read', now()));
  }

  /** Everything known of a device let go: nothing known until heard, sent, read or said again. */
  forget(page: Pick<DevicePage, 'name'>): void {
    this.#states.delete(page.name);
  }

  /** A message over the wire folded into its device's state: heard where the device sent it, sent where the app did. */
  #take(m: Tapped): void {
    const found = devices.found.find((f) => (m.dir === 'rx' ? f.input?.name : f.output?.name) === m.port);
    const page = found && devices.pageFor(found);
    if (!page) return;
    const parameters = parametersOf(page);
    if (!parameters.length) return;
    const was = this.of(page);
    const next = follow(was, parameters, m.data, channelsSet(page), m.dir === 'rx' ? 'heard' : 'sent', now());
    if (next !== was) this.#states.set(page.name, next);
  }
}

export const states = new States();
