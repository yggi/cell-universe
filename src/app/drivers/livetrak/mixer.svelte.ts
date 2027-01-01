// A LiveTrak's mixer as heard and as set from here (decisions 055 and 056): a view of its device's state (decision 074,
// `states.svelte.ts`), which follows the wire both ways for the visit, so a value the mixer sends is known as heard and
// one sent from here, by anyone, as sent. What is sent is judged as every
// device's is (decision 073): its controls and its scenes are parameters, done at once by default; a preset sent or a
// scene recalled is kept in the library's history (decision 062) with an Undo that sends back what was heard before, and
// says which controls it can't, never having heard them.
import { L6MAX_MIX, LIVETRAK_MIXER, mixerNamed, recallMessage, type DevicePage, type MixerState } from '../../../core';
import { states } from '../../states.svelte';
import { devices } from '../../devices.svelte';
import { channelsSet } from '../channels';
import { changes, undoAction } from '../../changes.svelte';
import { notify } from '../../notify.svelte';

/** The map of a device's mixer, by its model. */
export const mapOf = (page: DevicePage) => mixerNamed(page.driver) ?? L6MAX_MIX;

/** The channel the mixer was set to in L6 Editor, as its page keeps it. */
export const mixerChannel = (page: DevicePage): number => channelsSet(page)[LIVETRAK_MIXER.id] ?? LIVETRAK_MIXER.channel;

class Mixers {
  /** What is known of the mixer: its controls' values, as its state knows them, and the scene last switched to. */
  of(page: DevicePage): MixerState {
    const known = states.of(page).values;
    const map = mapOf(page);
    const values = Object.fromEntries(
      Object.entries(known)
        .filter(([id]) => map.control(id))
        .map(([id, k]) => [id, k.value]),
    );
    return known.scene ? { values, scene: known.scene.value } : { values };
  }

  forget(page: DevicePage): void {
    states.forget(page);
  }

  /** The values sent as control changes, each then known as sent; false when the device is not there or they may not go (`asked`: the person said yes). */
  send(page: DevicePage, values: Readonly<Record<string, number>>, channel = mixerChannel(page), asked = false): boolean {
    const messages = mapOf(page).setMessages(values, channel);
    if (!messages.length) return true;
    // each message that goes out is known as sent by the state, which follows the wire
    for (const m of messages) if (!devices.play(page, m, undefined, 'person', asked)) return false;
    return true;
  }

  /** A preset's values sent to the device, as far as the person's allowance goes, told with an Undo that sends back the ones heard before. */
  async apply(page: DevicePage, values: Readonly<Record<string, number>>, what: string): Promise<boolean> {
    const channel = mixerChannel(page);
    const map = mapOf(page);
    const nameOf = (id: string) => map.control(id)?.name ?? id;
    const { back, unheard } = map.overwrites(this.of(page), values);
    if (!(await devices.allows(page, map.setMessages(values, channel), 'person', `It sets ${Object.keys(values).length} controls.`))) return false;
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
