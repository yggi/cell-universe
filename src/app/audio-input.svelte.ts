// The input of this computer's an audio part plays (decision 186's `input`, played from decision 185's step 7): chosen in
// this browser by its label, never in the library, as the output is (./output.svelte.ts): a play says "this computer's
// input", each computer which interface that is.
import { inputDevices, type InputDevice } from '@yggi/cell-ui/web';
import { keepText, keptText } from './kept';

const KEY = 'audio-input';

class AudioInput {
  /** The input chosen, by its label; '' is the system's default. */
  label = $state(keptText(KEY) ?? '');
  /** The inputs the system lists, named once one has been allowed. */
  devices = $state.raw<InputDevice[]>([]);

  async list(): Promise<void> {
    this.devices = await inputDevices();
  }

  choose(label: string): void {
    this.label = label;
    keepText(KEY, label || undefined);
  }

  /** The chosen input's id where it is here; undefined the system's default. */
  async deviceId(): Promise<string | undefined> {
    if (!this.label) return undefined;
    if (!this.devices.some((d) => d.label === this.label)) await this.list();
    return this.devices.find((d) => d.label === this.label)?.id;
  }
}

export const audioInput = new AudioInput();
