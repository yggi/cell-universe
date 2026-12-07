// What is heard, seen (decision 067): a tap on the app's own output (whatever it renders, synthesises or plays), or on a
// device's audio input, where the sound a device makes of the notes sent to it comes back into the computer (the EP-133's
// USB audio, an interface's inputs). A device's input is only looked at, never sent on, so nothing loops back. Which
// picture is shown is kept in this browser.
import { analyserTap, type Tap } from '@yggi/cell-ui/web';
import type { DevicePage } from '../core';
import { output as audioOutput, playbackTap } from './audio';
import { devices } from './devices.svelte';
import { keepText, keptText } from './kept';
import { playback } from './playback.svelte';

export const VIEWS = ['level', 'scope', 'spectrum', 'waterfall', 'tuner'] as const;
export type ListenView = (typeof VIEWS)[number];

/** The devices whose sound comes back on an audio input. */
export const listenable = (): DevicePage[] => devices.pages().filter((p) => !!devices.audioFor(p)?.input);

class Listen {
  view = $state<ListenView>((VIEWS as readonly string[]).includes(keptText('listen.view') ?? '') ? (keptText('listen.view') as ListenView) : 'spectrum');
  /** '' the app's output, else a device page's name. */
  source = $state('');
  tap = $state.raw<Tap | undefined>();
  problem = $state('');
  #stop: (() => void) | null = null;

  setView(v: ListenView): void {
    this.view = v;
    keepText('listen.view', v);
  }

  /** The source a person most likely wants: the device what plays is sent to, where its sound comes back; else the app. */
  guess(): string {
    const through = playback.now?.through ?? '';
    return listenable().find((p) => through.includes(p.title))?.name ?? '';
  }

  /** Looks at a source, letting go of the last. */
  async open(source: string): Promise<void> {
    this.close();
    this.source = source;
    this.problem = '';
    if (!source) {
      audioOutput(); // (the app's output made, so it can be looked at before anything plays)
      this.tap = playbackTap();
      return;
    }
    const page = devices.pages().find((p) => p.name === source);
    const input = page ? devices.audioFor(page)?.input : undefined;
    if (!page || !input) return void (this.problem = 'Its audio input is not here.');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: input.id }, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (this.source !== source) return stream.getTracks().forEach((t) => t.stop());
      const { context } = audioOutput();
      const node = context.createMediaStreamSource(stream);
      const tap = analyserTap(node, 2);
      this.tap = tap;
      this.#stop = () => {
        tap.stop();
        node.disconnect();
        stream.getTracks().forEach((t) => t.stop());
      };
    } catch (e) {
      this.problem = `${page.title}'s input could not be opened: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  close(): void {
    this.#stop?.();
    this.#stop = null;
    this.tap = undefined;
  }
}

export const listen = new Listen();
