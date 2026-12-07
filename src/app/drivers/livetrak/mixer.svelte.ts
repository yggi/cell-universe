// The L6max's mixer as heard and as set from here (decisions 055 and 056): each device's state followed from its control
// port while its page is open, kept for the visit; a value sent from here known as sent. What is sent is judged as every
// device's is (decision 067): its controls and its scenes are parameters, done at once by default; a preset sent or a
// scene recalled is kept in the library's history (decision 062) with an Undo that sends back what was heard before, and
// says which controls it can't, never having heard them.
import { SvelteMap } from 'svelte/reactivity';
import { L6MAX_CONTROLS, L6MAX_MIXER, UNHEARD, controlById, followMixer, overwrites, recallMessage, sent, setMessages, type DevicePage, type MixerState } from '../../../core';
import { devices } from '../../devices.svelte';
import { channelsSet } from '../channels';
import { changes, undoAction } from '../../changes.svelte';
import { notify } from '../../notify.svelte';

const nameOf = (id: string) => controlById(id)?.name ?? id;

/** The channel the mixer was set to in L6 Editor, as its page keeps it. */
export const mixerChannel = (page: DevicePage): number => channelsSet(page)[L6MAX_MIXER.id] ?? L6MAX_MIXER.channel;

class Mixers {
  #states = new SvelteMap<string, MixerState>();

  of(page: DevicePage): MixerState {
    return this.#states.get(page.name) ?? UNHEARD;
  }

  /** Listens to the device's control port on its channel, folding what it sends into its state; returns the stop. */
  follow(page: DevicePage, channel: number): () => void {
    return devices.listen(page, (data) => {
      const was = this.of(page);
      const now = followMixer(was, data, channel);
      if (now !== was) this.#states.set(page.name, now);
    });
  }

  forget(page: DevicePage): void {
    this.#states.delete(page.name);
  }

  /** The values sent as control changes, each then known as sent; false when the device is not there or they may not go (`asked`: the person said yes). */
  send(page: DevicePage, values: Readonly<Record<string, number>>, channel = mixerChannel(page), asked = false): boolean {
    const messages = setMessages(values, channel);
    if (!messages.length) return true;
    for (const m of messages) if (!devices.play(page, m, undefined, 'person', asked)) return false;
    this.#states.set(page.name, sent(this.of(page), values));
    return true;
  }

  /** A preset's values sent to the device, as far as the person's allowance goes, told with an Undo that sends back the ones heard before. */
  async apply(page: DevicePage, values: Readonly<Record<string, number>>, what: string): Promise<boolean> {
    const channel = mixerChannel(page);
    const { back, unheard } = overwrites(this.of(page), values);
    if (!(await devices.allows(page, setMessages(values, channel), 'person', `It sets ${Object.keys(values).length} controls.`))) return false;
    if (!this.send(page, values, channel, true)) {
      notify(`${page.title} is not plugged in.`, 'error');
      return false;
    }
    const said = `Sent ${what} to ${page.title}: ${Object.keys(values).length} controls.${unheard.length ? ` ${unheard.length} of them never heard here (${unheard.slice(0, 3).map(nameOf).join(', ')}${unheard.length > 3 ? '…' : ''}): Undo can't set those back.` : ''}`;
    const c = Object.keys(back).length ? changes.device(said, () => this.#back(page, back)) : null;
    notify(said, 'ok', c ? undoAction(() => c.id) : undefined);
    return true;
  }

  /** A scene on the mixer recalled by its program change, as far as the person's allowance goes; what was heard before sent back by its Undo. */
  async recall(page: DevicePage, program: number, label: string): Promise<boolean> {
    const state = this.of(page);
    const heard = Object.keys(state.values).length;
    const channel = mixerChannel(page);
    const message = recallMessage(program, channel);
    if (!(await devices.allows(page, [message], 'person', `The mixer sets every control to what scene ${label} holds; its settings now are lost unless saved to a scene on it.`)))
      return false;
    if (!devices.play(page, message, undefined, 'person', true)) {
      notify(`${page.title} is not plugged in.`, 'error');
      return false;
    }
    this.#states.set(page.name, followMixer(state, message, channel));
    const said = `Recalled scene ${label} on ${page.title}.${heard ? '' : ' None of its controls had been heard here, so Undo has nothing to send back.'}`;
    const c = heard ? changes.device(said, () => this.#back(page, state.values, channel)) : null;
    notify(said, 'ok', c ? undoAction(() => c.id) : undefined);
    return true;
  }

  /** What was heard before sent back, an undo's way back; refused when the mixer is unplugged. */
  #back(page: DevicePage, values: Readonly<Record<string, number>>, channel?: number): void {
    if (!this.send(page, values, channel)) throw new Error(`${page.title} is not plugged in.`);
  }
}

export const mixers = new Mixers();
export const CONTROL_COUNT = L6MAX_CONTROLS.length;
