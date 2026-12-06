// The audio output everything the app plays goes to (yggi/cell-universe#46): audition, a score's browser voices and
// Record's monitor, each an audio context attached here, all sent to the one output chosen. The choice is kept in this
// browser by the output's label, never in the library: an output's id is per site and per machine and changes when the
// site's data is cleared, while its label is what the system calls it, as a MIDI port's name is (decision 013).

/** An audio context as Chrome has it (110 and later): it can be sent to an output of its choice. */
type Sinkable = AudioContext & { setSinkId?(id: string): Promise<void>; readonly sinkId?: string };

export interface OutputDevice {
  readonly id: string;
  readonly label: string;
}

const KEY = 'cell-universe:audio-output';
/** The browser's own entries for whatever the system's default is, not outputs of their own. */
const PSEUDO = new Set(['default', 'communications']);

function load(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

function save(label: string): void {
  try {
    if (label) localStorage.setItem(KEY, label);
    else localStorage.removeItem(KEY);
  } catch {
    // a private window or blocked storage: the choice lasts this visit
  }
}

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
  readonly choosable = typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype;
  #contexts = new Set<Sinkable>();
  #watching = false;

  /** Lists the outputs, and from then on follows the system's as interfaces come and go. */
  async list(): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    if (!this.#watching) {
      this.#watching = true;
      navigator.mediaDevices.addEventListener?.('devicechange', () => void this.list().then(() => this.#applyAll()));
    }
    const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput' && !PSEUDO.has(d.deviceId));
    this.unnamed = all.length > 0 && all.every((d) => !d.label);
    this.devices = all.filter((d) => d.label).map((d) => ({ id: d.deviceId, label: d.label }));
  }

  /** Sends everything that plays to the output of this label, '' the system's default, and keeps the choice. */
  async choose(label: string): Promise<void> {
    this.label = label;
    save(label);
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

  async #apply(context: Sinkable): Promise<void> {
    if (!context.setSinkId || context.state === 'closed') return;
    const device = this.label ? this.devices.find((d) => d.label === this.label) : undefined;
    const id = device?.id ?? '';
    this.problem = this.label && !device && !this.unnamed ? `${this.label} is not connected; the default output plays.` : '';
    if ((context.sinkId ?? '') === id) return;
    try {
      await context.setSinkId(id);
    } catch (error) {
      this.problem = `${this.label || 'The default output'} could not be used: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
}

export const output = new Output();
