// The MIDI log (decision 027): every message over the wire, both ways, told in words and labelled with the controls the
// devices' drivers name and the person learned; recorded as a trace into the library; and learning, a control heard and
// named, kept on its device's page. It only listens: nothing here sends, so the log never changes what goes on the wire.
import {
  addressOfMessage,
  controlsWith,
  describe,
  hex,
  isStream,
  Learner,
  newTrace,
  addressOf,
  traced,
  tracePages,
  withKey,
  type Described,
  type DeviceControl,
  type DevicePage,
  type Heard,
  type NamedControl,
  type TraceMessage,
} from '../core';
import { ParameterReader, readChannelMessage } from '@yggi/webmidi/core';
import { sha256 } from '../web/codec';
import type { Tapped } from '../web/local/midi';
import { devices } from './devices.svelte';
import { messageNamed, namesOf } from './names.svelte';
import { channelsSet } from './drivers/channels';
import { editPage } from './pages.svelte';
import { route } from './route.svelte';
import { keep as keepChange } from './changes.svelte';
import { now, session } from './session.svelte';

export interface Entry {
  readonly id: number;
  /** Milliseconds from when the log began. */
  readonly t: number;
  readonly dir: 'tx' | 'rx';
  readonly port: string;
  readonly hex: string;
  readonly d: Described;
  /** The device page its port belongs to, if one. */
  readonly device?: string;
  /** The control it is, by a driver's or a learned name. */
  readonly control?: NamedControl;
  /** What its value is called on the device: a program's name, a range's (decision 212). */
  readonly words?: string;
  /** The part its channel belongs to. */
  readonly part?: string;
  /** An NRPN a data entry sets, by number. */
  readonly nrpn?: number;
}

/** How many messages the log keeps; older ones leave as new ones come. */
export const KEEP = 2000;

class MidiLog {
  entries = $state.raw<readonly Entry[]>([]);
  paused = $state(false);
  /** Whether the log is listening. */
  on = $state(false);
  /** A recording under way: when it began, how many messages it holds so far (counted once a frame). */
  recording = $state.raw<{ readonly start: number; readonly count: number } | null>(null);
  /** What the recording holds, appended to as messages come. */
  #recorded: TraceMessage[] = [];
  learning = $state(false);
  heard = $state.raw<readonly Heard[]>([]);
  /** Messages seen, kept or not. */
  seen = $state(0);

  #stop: (() => void) | null = null;
  #start = 0;
  #id = 0;
  #learner = new Learner();
  #parameters = new ParameterReader();
  #pending: Entry[] = [];
  #frame = 0;

  /** The device page a port's label belongs to, among the devices plugged in: the port it speaks by, not its other ports (decision 081). */
  deviceOf(port: string): DevicePage | undefined {
    const found = devices.found.find((f) => devices.portLabel('rx', f.input?.id) === port || devices.portLabel('tx', f.output?.id) === port);
    return found && devices.pageFor(found);
  }

  /** The device page a message's port belongs to, by its id. */
  #deviceAt(m: Tapped): DevicePage | undefined {
    const found = devices.foundAt(m.dir, m.id);
    return found && devices.pageFor(found);
  }

  start(): void {
    if (this.#stop || !devices.midi) return;
    this.#start = performance.now();
    this.#stop = devices.tap((m) => this.#take(m));
    this.on = true;
  }

  stop(): void {
    this.#stop?.();
    this.#stop = null;
    this.on = false;
  }

  clear(): void {
    this.entries = [];
    this.seen = 0;
  }

  #take(m: Tapped): void {
    const d = describe(m.data);
    const t = m.time - this.#start;
    this.seen++;
    if (this.recording) {
      this.#recorded.push(traced(m.dir, m.data, t - this.recording.start, m.port));
      this.#soon();
    }
    const page = this.#deviceAt(m);
    if (this.learning && m.dir === 'rx') {
      this.#learner.take(m.data, m.port);
      this.heard = this.#learner.heard();
    }
    if (this.paused) return;
    const message = readChannelMessage(m.data);
    const parameter = m.dir === 'rx' ? this.#parameters.read(message) : null;
    const nrpn = parameter?.type === 'nrpn' ? parameter.parameter : undefined;
    const index = page && namesOf(page).index;
    const at = parameter ?? message;
    const address = at && addressOfMessage(at);
    const said = page && messageNamed(page, m.data);
    const part = index && d.channel ? index.parts.get(d.channel) : undefined;
    // (the part stands beside it in the log)
    const name = said && (part && said.name.startsWith(`${part} `) ? said.name.slice(part.length + 1) : said.name);
    // (one for the program that plays comes before the name its number has under any)
    const named = index && address ? index.controls.get(addressOf(address)) : undefined;
    const control: NamedControl | undefined = name && address && (said.parameter.when || !named) ? { ...address, name, source: said.parameter.when ? 'learned' : 'driver' } : named;
    this.#pending.push({
      id: ++this.#id,
      t,
      dir: m.dir,
      port: m.port,
      hex: hex(m.data),
      d,
      ...(page ? { device: page.name } : {}),
      ...(control ? { control } : {}),
      ...(said?.words !== undefined ? { words: said.words } : {}),
      ...(part ? { part } : {}),
      ...(nrpn !== undefined ? { nrpn } : {}),
    });
    this.#soon();
  }

  /** A knob turned sends a hundred messages a second: the list and the recording's count take them once a frame. */
  #soon(): void {
    if (!this.#frame) this.#frame = requestAnimationFrame(() => this.#flush());
  }

  #flush(): void {
    this.#frame = 0;
    if (this.recording && this.recording.count !== this.#recorded.length) this.recording = { ...this.recording, count: this.#recorded.length };
    const next = [...this.entries, ...this.#pending];
    this.#pending = [];
    this.entries = next.length > KEEP ? next.slice(next.length - KEEP) : next;
  }

  record(): void {
    this.start();
    this.#recorded = [];
    this.recording = { start: performance.now() - this.#start, count: 0 };
  }

  /** The recording stopped, and kept in the library as a trace page, or dropped. */
  async stopRecording(keep: { title: string; note?: string } | null): Promise<void> {
    const r = this.recording && { messages: this.#recorded };
    this.recording = null;
    this.#recorded = [];
    if (!keep || !r || !r.messages.length) return;
    const ports = new Set(r.messages.map((m) => m.port));
    const one = ports.size === 1 ? this.deviceOf([...ports][0]!) : undefined;
    await session.task('Keeping the trace…', async () => {
      const trace = newTrace('cell-universe', now(), r.messages, keep.note ? { note: keep.note } : {});
      const got = await tracePages(trace, {
        title: keep.title,
        dir: 'traces',
        sha256,
        taken: session.taken,
        added: now(),
        tags: ['trace'],
        ...(one ? { device: one.name } : {}),
      });
      await keepChange({ say: `${keep.title}: ${r.messages.length} messages kept as a trace.`, write: got.files });
      route.go('data', got.name);
    });
  }

  learn(on: boolean): void {
    if (on) this.start();
    this.learning = on;
    if (!on) this.forgetHeard();
  }

  forgetHeard(): void {
    this.#learner.clear();
    this.heard = [];
  }

  /** A heard control named and kept on its device's page, a name it had before replaced. */
  async keep(page: DevicePage, control: DeviceControl): Promise<boolean> {
    const ok = await editPage(
      'Naming the control…',
      page,
      (t) => withKey(t, 'controls', controlsWith(page.meta, control, control, channelsSet(page))),
      `${control.name} is named on ${page.title}.`,
    );
    return ok;
  }

  /** A learned control let go from its device's page. */
  async unname(page: DevicePage, control: NamedControl): Promise<boolean> {
    const ok = await editPage(
      'Removing the name…',
      page,
      (t) => withKey(t, 'controls', controlsWith(page.meta, control, undefined, channelsSet(page))),
      `${control.name} is no longer named on ${page.title}.`,
    );
    return ok;
  }
}

export const midiLog = new MidiLog();

/** What the log shows: a direction, the stream (clock, active sensing) or not, a port, a kind, words. */
export interface LogFilter {
  dir: 'both' | 'tx' | 'rx';
  stream: boolean;
  port: string;
  kind: string;
  words: string;
}

export const shown = (e: Entry, f: LogFilter): boolean =>
  (f.dir === 'both' || e.dir === f.dir) &&
  (f.stream || !isStream(e.d.kind)) &&
  (!f.port || e.port === f.port) &&
  (!f.kind || e.d.kind === f.kind) &&
  (!f.words || `${e.d.text} ${e.control?.name ?? ''} ${e.words ?? ''} ${e.part ?? ''} ${e.hex}`.toLowerCase().includes(f.words.toLowerCase()));
