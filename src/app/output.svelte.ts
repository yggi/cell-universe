// The audio output everything the app plays goes to (yggi/cell-universe#46): audition, a score's browser voices and
// Record's monitor, each an audio context attached here, all sent to the one output chosen. The choice is kept in this
// browser by the output's label, never in the library: an output's id is per site and per machine and changes when the
// site's data is cleared, while its label is what the system calls it, as a MIDI port's name is (decision 013).

export interface OutputDevice {
  readonly id: string;
  readonly label: string;
}

import { sendTo, sinkable } from '../web/local/sink';
import { audioPorts, listsAudio, onAudioChange } from '../web/local/audio';
import { keepText, keptText } from './kept';

const KEY = 'audio-output';
/** The browser's own entries for whatever the system's default is, not outputs of their own. */
const PSEUDO = new Set(['default', 'communications']);

const load = (): string => keptText(KEY, 'cell-universe:audio-output') ?? '';
const save = (label: string): void => keepText(KEY, label || undefined);

class Output {
  /** The output chosen, by its label; '' is the system's default. */
  label = $state(load());
  /** The outputs the system lists, named once an input has been allowed (the browser hides their names until then). */
  devices = $state.raw<OutputDevice[]>([]);
  /** Whether the outputs are listed without names, so none can be chosen yet. */
  unnamed = $state(false);
  /** What went wrong sending sound to the chosen output, in words; '' when nothing did. */
  problem = $state('');
  /** Whether this browser can send an audio context to an output of its choice. */
  readonly choosable = sinkable();
  /** A play's own output while it plays (decision 185 step 7), by its label, in place of the one chosen; null where none. */
  held = $state<string | null>(null);
  #contexts = new Set<AudioContext>();
  #watching = false;

  /** Lists the outputs, and from then on follows the system's as interfaces come and go. */
  async list(): Promise<void> {
    if (!listsAudio()) return;
    if (!this.#watching) {
      this.#watching = true;
      onAudioChange(() => void this.list().then(() => this.#applyAll()));
    }
    const all = (await audioPorts()).filter((d) => d.kind === 'output' && !PSEUDO.has(d.id));
    this.unnamed = all.length > 0 && all.every((d) => !d.label);
    this.devices = all.filter((d) => d.label).map((d) => ({ id: d.id, label: d.label }));
  }

  /** Sends everything that plays to the output of this label, '' the system's default, and keeps the choice. */
  async choose(label: string): Promise<void> {
    this.label = label;
    save(label);
    await this.#applyAll();
  }

  /** Everything sent to the output of this label while a play plays there, or back to the one chosen (null); not kept. */
  async hold(label: string | null): Promise<void> {
    this.held = label;
    if (label && !this.devices.length) await this.list();
    await this.#applyAll();
  }

  /** A context whose sound goes to the chosen output, now and as the choice changes. */
  async attach(context: AudioContext): Promise<void> {
    this.#contexts.add(context);
    if (this.label && !this.devices.length) await this.list();
    await this.#apply(context);
  }

  detach(context: AudioContext): void {
    this.#contexts.delete(context);
  }

  async #applyAll(): Promise<void> {
    await Promise.all([...this.#contexts].map((c) => this.#apply(c)));
  }

  async #apply(context: AudioContext): Promise<void> {
    if (!this.choosable || context.state === 'closed') return;
    const label = this.held ?? this.label;
    const device = label ? this.devices.find((d) => d.label === label) : undefined;
    const id = device?.id ?? '';
    this.problem = label && !device && !this.unnamed ? `${label} is not connected; the default output plays.` : '';
    try {
      await sendTo(context, id);
    } catch (error) {
      this.problem = `${label || 'The default output'} could not be used: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
}

export const output = new Output();
