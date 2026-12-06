// The L6max's mixer as heard and as set from here (decisions 055 and 056): each device's state followed from its control
// port while its page is open, kept for the visit; a value sent from here known as sent. A control never heard has no way
// back, so sending to one is asked first (decision 022, as the EP-133's X and Y are), once a visit, or never again in
// this browser; a preset sent or a scene recalled is told with an Undo that sends back what was heard before.
import { SvelteMap } from 'svelte/reactivity';
import { L6MAX_CONTROLS, UNHEARD, controlById, followMixer, overwrites, recallMessage, sent, setMessages, type DevicePage, type MixerState } from '../../../core';
import { devices } from '../../devices.svelte';
import { dialogs } from '../../dialogs.svelte';
import { channelOf } from '../../midilog.svelte';
import { notify } from '../../notify.svelte';

const QUIET = 'cell-universe.mixer.unasked';
const readQuiet = (): boolean => {
  try {
    return globalThis.localStorage?.getItem(QUIET) === 'yes';
  } catch {
    return false;
  }
};

const nameOf = (id: string) => controlById(id)?.name ?? id;

class Mixers {
  #states = new SvelteMap<string, MixerState>();
  /** The devices sending to an unheard control was said yes to this visit. */
  #allowed = new SvelteMap<string, true>();
  quiet = $state(readQuiet());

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

  /** Whether an unheard control may be sent to without asking. */
  mayOverwrite(page: DevicePage): boolean {
    return this.quiet || this.#allowed.has(page.name);
  }

  allow(page: DevicePage, always = false): void {
    this.#allowed.set(page.name, true);
    if (!always) return;
    this.quiet = true;
    try {
      globalThis.localStorage?.setItem(QUIET, 'yes');
    } catch {
      // asked again on the next visit
    }
  }

  askAgain(): void {
    this.quiet = false;
    this.#allowed.clear();
    try {
      globalThis.localStorage?.removeItem(QUIET);
    } catch {
      // nothing kept
    }
  }

  /** The values sent as control changes, each then known as sent; false when the device is not there. */
  send(page: DevicePage, values: Readonly<Record<string, number>>, channel = channelOf(page)): boolean {
    const messages = setMessages(values, channel);
    if (!messages.length) return true;
    for (const m of messages) if (!devices.play(page, m)) return false;
    this.#states.set(page.name, sent(this.of(page), values));
    return true;
  }

  /**
   * A preset's values sent to the device, asked first where any control it sets was never heard (no way back), told
   * with an Undo that sends back the ones heard before.
   */
  async apply(page: DevicePage, values: Readonly<Record<string, number>>, what: string): Promise<boolean> {
    const { back, unheard } = overwrites(this.of(page), values);
    if (unheard.length && !this.mayOverwrite(page)) {
      const yes = await dialogs.ask({
        title: `Send ${what} to ${page.title}?`,
        body: `It sets ${Object.keys(values).length} controls. ${unheard.length} of them haven't been heard from the mixer, so what they are now can't be set back: move them on the mixer first to keep a way back.`,
        list: unheard
          .slice(0, 12)
          .map(nameOf)
          .concat(unheard.length > 12 ? [`and ${unheard.length - 12} more`] : []),
        confirm: 'Send',
      });
      if (!yes) return false;
      this.allow(page);
    }
    if (!this.send(page, values)) {
      notify(`${page.title} is not plugged in.`, 'error');
      return false;
    }
    const undo = Object.keys(back).length;
    notify(
      `Sent ${what} to ${page.title}: ${Object.keys(values).length} controls.`,
      'ok',
      undo ? { label: 'Undo', run: () => void (this.send(page, back) && notify(`Set back the ${undo} controls heard before.`, 'ok')) } : undefined,
    );
    return true;
  }

  /** A scene on the mixer recalled by its program change, always asked: it sets every control, what the mixer held lost unless saved on it. */
  async recall(page: DevicePage, program: number, label: string): Promise<boolean> {
    const state = this.of(page);
    const heard = Object.keys(state.values).length;
    const yes = await dialogs.ask({
      title: `Recall scene ${label} on ${page.title}?`,
      body: `The mixer sets every control to what scene ${label} holds; its settings now are lost unless saved to a scene on it. ${heard ? `The ${heard} controls heard here can be sent back with Undo.` : 'None of its controls has been heard here, so nothing can be sent back.'}`,
      confirm: `Recall ${label}`,
      danger: true,
    });
    if (!yes) return false;
    const channel = channelOf(page);
    if (!devices.play(page, recallMessage(program, channel))) {
      notify(`${page.title} is not plugged in.`, 'error');
      return false;
    }
    this.#states.set(page.name, followMixer(state, recallMessage(program, channel), channel));
    notify(`Recalled scene ${label} on ${page.title}.`, 'ok', heard ? { label: 'Undo', run: () => void this.send(page, state.values, channel) } : undefined);
    return true;
  }
}

export const mixers = new Mixers();
export const CONTROL_COUNT = L6MAX_CONTROLS.length;
