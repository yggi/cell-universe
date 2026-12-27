// The controllers played into a play's parts of its score (decision 202), heard while its stage is open or while it
// plays: each part's struck on the instrument its keys are played on, through its first processor of events, as its keys
// by hand are. Several parts sound at once, a live shell each, apart from the one the keys under a stage open.
import { engineOfFeature, eventsOfVoicing, isHost, partInputsOf, partVoice, takesChannel, type Performance, type ScorePart, type FeatureValues, type Voicing } from '../core';
import { devices } from './devices.svelte';
import { Hands } from './hands.svelte';
import { HOST_PAGE } from './host-page';
import { partSteps, stepRecording } from './step-recording.svelte';
import type { AuditionTarget } from './targets.svelte';

/** A part's voice played by hand: its first of cells, or a device's on its channel; none, nothing plays it. */
export interface HandsVoice {
  readonly part: ScorePart;
  readonly v: Voicing;
  /** Its place among the play's voices. */
  readonly i: number;
  readonly target: AuditionTarget;
  /** The play's own transposition. */
  readonly transpose: number;
}

const playedByHand = (t: AuditionTarget | undefined): t is AuditionTarget => !!t?.cells || (t?.kind === 'midi' && !!t.output && !!t.channel);

/** The voice a part is played by hand on. */
export function handsVoiceOf(p: Performance, part: ScorePart, targetOf: (id: string) => AuditionTarget | undefined): HandsVoice | undefined {
  for (const [i, v] of p.voicings.entries()) {
    const target = v.part === part.id ? targetOf(v.to) : undefined;
    if (playedByHand(target)) return { part, v, i, target, transpose: p.transpose ?? 0 };
  }
  return undefined;
}

/** The processor its keys go through: its first that is a page, with the values its card sets. */
export function handsThrough(v: Voicing): { readonly through?: string; readonly values?: FeatureValues } {
  const events = eventsOfVoicing(v);
  const n = events.findIndex((e) => engineOfFeature(e) === undefined);
  const values = n < 0 ? undefined : v.eventValues?.[n];
  return n < 0 ? {} : { through: events[n]!, ...(values ? { values } : {}) };
}

/** The notes struck on a voice and not let go: each let go where it was struck, whatever changed since. */
export class Struck {
  /** What a part's keys are written into its steps by (decision 204), where it isn't the shell's id. */
  readonly #steps: string | undefined;
  constructor(steps?: string) {
    this.#steps = steps;
  }
  #held = new Map<number, { readonly send: (data: readonly number[]) => void; readonly as: number; readonly on: string; readonly steps: string }>();

  strike(shell: Hands, id: string, h: HandsVoice, note: number, velocity: number): void {
    const { target, v, part } = h;
    const steps = this.#steps ?? id;
    const send = target.cells
      ? (data: readonly number[]) => shell.send(id, target, data, v.knobs, partVoice(part))
      : (data: readonly number[]) => target.output?.()?.send([(data[0]! & 0xf0) | (target.channel! - 1), data[1]!, data[2]!]);
    // (moved as its notes are, by the play's and its voice's Transpose, decision 188; a part of drums kept on its keys)
    const shift = part.drums || target.role === 'drums' ? 0 : h.transpose + (v.transpose ?? 0);
    const as = Math.max(0, Math.min(127, note + shift));
    // (struck again elsewhere before it was let go: let go there first)
    const was = this.#held.get(note);
    if (was && (was.as !== as || was.on !== target.id)) this.letGo(note);
    this.#held.set(note, { send, as, on: target.id, steps });
    stepRecording.at(steps)?.strike(as, velocity);
    send([0x90, as, Math.max(1, Math.min(127, velocity))]);
  }

  letGo(note: number): void {
    const was = this.#held.get(note);
    if (!was) return;
    this.#held.delete(note);
    was.send([0x80, was.as, 0]);
    stepRecording.at(was.steps)?.letGo(was.as);
  }

  letAllGo(): void {
    [...this.#held.keys()].forEach((n) => this.letGo(n));
  }
}

/** What a play's parts are played by, now. */
interface Playing {
  readonly performance: Performance;
  readonly parts: readonly ScorePart[];
  readonly targetOf: (id: string) => AuditionTarget | undefined;
}

/** One part's: its shell, what it is struck on, and each controller listened to. */
interface Lane {
  voice: HandsVoice;
  through: string;
  on: string;
  readonly shell: Hands;
  readonly struck: Struck;
  /** By its device's port and channels: let go of as either changes. */
  readonly heard: Map<string, () => void>;
}

class PartInputs {
  /** Who asks for a play's controllers: its stage, and the play as it plays; the stage's word first. */
  #asked = new Map<string, { stage?: Playing; play?: Playing }>();
  #lanes = new Map<string, Map<string, Lane>>();

  /** Its controllers heard from now on, in place of what `who` said before; what comes back takes it back, silent once nobody asks. */
  hear(key: string, who: 'stage' | 'play', now: Playing): () => void {
    this.#asked.set(key, { ...this.#asked.get(key), [who]: now });
    this.#settle(key);
    return () => {
      const { [who]: mine, ...rest } = this.#asked.get(key) ?? {};
      if (mine !== now) return;
      if (Object.keys(rest).length) this.#asked.set(key, rest);
      else this.#asked.delete(key);
      this.#settle(key);
    };
  }

  #settle(key: string): void {
    const asked = this.#asked.get(key);
    const now = asked?.stage ?? asked?.play;
    const lanes = this.#lanes.get(key) ?? new Map<string, Lane>();
    const wanted = new Set<string>();
    for (const part of now?.parts ?? []) {
      const inputs = partInputsOf(now!.performance, part.id);
      const voice = inputs.length ? handsVoiceOf(now!.performance, part, now!.targetOf) : undefined;
      if (!voice) continue;
      wanted.add(part.id);
      const id = `${key}#in#${part.id}`;
      const by = voice.target.cells ? handsThrough(voice.v) : {};
      const through = JSON.stringify([voice.target.id, by]);
      const had = lanes.get(part.id);
      const lane: Lane = had ?? { voice, through: '', on: '', shell: new Hands(false, partSteps(key, part.id)), struck: new Struck(partSteps(key, part.id)), heard: new Map() };
      if (lane.through !== through) {
        // (values alone set anew: a sequencer that plays goes on with the keys it holds, decision 203)
        const on = JSON.stringify([voice.target.id, by.through]);
        if (lane.on !== on) {
          lane.struck.letAllGo();
          lane.shell.close(id);
        }
        lane.shell.choose(id, by.through, by.values);
        lane.through = through;
        lane.on = on;
      }
      lane.voice = voice;
      lanes.set(part.id, lane);
      const ports = new Set<string>();
      for (const x of inputs) {
        const page = isHost(x.from) ? HOST_PAGE : devices.pages().find((p) => p.name === x.from);
        const port = page && (isHost(x.from) ? 'surface' : devices.portsOf(page, 'played')?.input?.id);
        if (!page || !port) continue;
        const at = JSON.stringify([port, x.channel ?? 0]);
        ports.add(at);
        if (lane.heard.has(at)) continue;
        const stop = devices.listen(
          page,
          ([status = 0, note = 0, velocity = 0]) => {
            const kind = status & 0xf0;
            if ((kind !== 0x80 && kind !== 0x90) || !takesChannel({ channel: x.channel ?? 0 }, (status & 0x0f) + 1)) return;
            if (kind === 0x90 && velocity > 0) lane.struck.strike(lane.shell, id, lane.voice, note, velocity);
            else lane.struck.letGo(note);
          },
          'played',
        );
        // (what it held is let go with it: its keys up are heard no more)
        lane.heard.set(at, () => (stop(), lane.struck.letAllGo()));
      }
      for (const [at, stop] of lane.heard)
        if (!ports.has(at)) {
          stop();
          lane.heard.delete(at);
        }
    }
    for (const [part, lane] of lanes)
      if (!wanted.has(part)) {
        lane.heard.forEach((stop) => stop());
        lane.shell.close();
        lanes.delete(part);
      }
    if (lanes.size) this.#lanes.set(key, lanes);
    else this.#lanes.delete(key);
  }
}

export const partInputs = new PartInputs();
