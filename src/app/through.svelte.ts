// Audio played live through a processor of cells (decision 180): an audio input of this computer's (a device's, a
// microphone) played into the processor's piece on cells' shell, `&in s=input(in)` (cells' decision 118), on the app's
// own output. One at a time; its controls (the piece's `free()`s) moved as it plays with no compile, its input and what
// it plays read back by cells' taps for two meters.
import { compileSource, MIX, voiceTap } from '@yggi/cells';
import { controlsOf, type Control } from '@yggi/cells/edit';
import type { ItemPage } from '../core';
import { AUDIO_INPUT, takesInput } from '../core/cells/audio';
import { instrumentText } from '../core/cells/through';
import { HANDS_RING, playLive, type LivePiece } from '../web/cells/live';
import { openInput } from '../web/local/audio';
import { output as audioOutput } from './audio';
import { cells } from './cells.svelte';

/** The input's voice in the piece, by the line that plays it: `&in s=input(in)` gives `in`. */
const inputVoice = (text: string): string | undefined => new RegExp(`^&(\\w+)\\b[^\\n#]*\\bs=input\\(${AUDIO_INPUT}\\)`, 'm').exec(text)?.[1];

/** A meter's fall: the share of its last level a frame keeps (about 20 dB a second at 60 frames). */
const FALL = 0.96;

class Through {
  /** The processor's page it plays through now, or null. */
  page = $state<string | null>(null);
  starting = $state(false);
  /** Whether it plays now: its input connected, its taps and controls read. */
  live = $state(false);
  problem = $state('');
  /** Its controls, with the value each holds now. */
  controls = $state.raw<readonly Control[]>([]);
  values = $state<Record<number, number>>({});
  /** The input's peak and what it plays, 0 to 1, as heard now. */
  levels = $state.raw<{ readonly input: number; readonly out: number }>({ input: 0, out: 0 });
  /** Seconds from a sound coming in to its being heard through it: the shell's ring, the device's own latencies on top. */
  latency = $state(0);
  /** Its input's frames that came too late, so played as silence. */
  late = $state(0);
  #piece: LivePiece | null = null;
  #stream: MediaStream | null = null;
  #source: MediaStreamAudioSourceNode | null = null;

  /** Its page's text read and played live, the input chosen (its device id; the default where left out) played into it. */
  async start(page: ItemPage, deviceId?: string): Promise<void> {
    this.stop();
    this.page = page.name;
    this.starting = true;
    this.problem = '';
    try {
      const text = instrumentText(await cells.textOf(page));
      if (!text || !takesInput(text)) throw new Error(`Its piece plays over no live input: a line like &in s=input(${AUDIO_INPUT}).`);
      const { context, node } = audioOutput();
      void context.resume();
      const stream = await openInput({ channels: 2, ...(deviceId ? { deviceId } : {}) });
      if (this.page !== page.name) return void stream.getTracks().forEach((t) => t.stop());
      this.#stream = stream;
      const piece = await playLive({ text, pages: [], sounds: {}, context, destination: node, ring: HANDS_RING, voices: true, inputs: [AUDIO_INPUT] });
      if (this.page !== page.name) return piece.close();
      this.#piece = piece;
      this.#source = context.createMediaStreamSource(stream);
      piece.connect(AUDIO_INPUT, this.#source);
      this.latency = piece.latency;
      const voice = inputVoice(text);
      await piece.tapSources([MIX, ...(voice ? [voiceTap(voice)] : [])]);
      this.controls = controlsOf(compileSource(text), text).filter((c) => c.played);
      this.values = Object.fromEntries(this.controls.map((c) => [c.index, c.value]));
      this.live = true;
      this.#meter(piece, voice ? voiceTap(voice) : undefined);
    } catch (e) {
      this.problem = e instanceof Error ? e.message : String(e);
      this.stop(true);
    } finally {
      this.starting = false;
    }
  }

  /** A control moved as it plays, from now: no compile (cells' decision 127). */
  async set(index: number, value: number): Promise<void> {
    this.values[index] = value;
    const ok = (await this.#piece?.set(index, value))?.ok;
    if (ok === false) this.problem = 'cells can’t move that one as it plays.';
  }

  /** Stopped: the input let go, the shell closed. */
  stop(keepProblem = false): void {
    this.#piece?.close();
    this.#piece = null;
    this.#source?.disconnect();
    this.#source = null;
    for (const t of this.#stream?.getTracks() ?? []) t.stop();
    this.#stream = null;
    this.page = null;
    this.live = false;
    this.controls = [];
    this.levels = { input: 0, out: 0 };
    this.late = 0;
    if (!keepProblem) this.problem = '';
  }

  #meter(piece: LivePiece, input: string | undefined): void {
    let frame = -1;
    let ticks = 0;
    const step = () => {
      if (this.#piece !== piece) return;
      const f = piece.heard();
      const peak = (source: string | undefined) => {
        const r = f && f.frame !== frame ? f.readings.find((x) => x.source === source) : undefined;
        return r ? Math.max(r.peak[0], r.peak[1]) : 0;
      };
      this.levels = { input: Math.max(this.levels.input * FALL, peak(input)), out: Math.max(this.levels.out * FALL, peak(MIX)) };
      if (f) frame = f.frame;
      if (++ticks % 30 === 0) void piece.inputLate().then((n) => this.#piece === piece && (this.late = n));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

export const through = new Through();
