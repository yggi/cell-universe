// How the app's pictures are drawn, from the settings (decision 050): a look chosen, or the theme's (decision 017);
// colour by pitch or by level; the tuner's reference. Every cell-ui view asks here.
import { settings } from './settings.svelte';
import { theme } from './theme.svelte';

class Pictures {
  /** cell-ui's look for a still picture (a waveform, a spectrogram, a roll): as chosen, or flat on dark and ink on light. */
  get look(): string {
    const v = settings.get('look');
    return v === 'auto' ? theme.look : String(v);
  }
  /** cell-ui's look for a live picture (a scope, a spectrum): as chosen, or amber on dark and ink on light. */
  get tube(): string {
    const v = settings.get('live-look');
    return v === 'auto' ? theme.tube : String(v);
  }
  /** Whether a picture of pitch is coloured by it. */
  get byPitch(): boolean {
    return settings.get('pitch-colour') === true;
  }
  get a4(): number {
    return Number(settings.get('a4'));
  }
  get inTune(): number {
    return Number(settings.get('in-tune'));
  }
  /** Whether one of Record's pictures runs on this machine. */
  runs(picture: 'scope' | 'spectrum' | 'waterfall' | 'tuner'): boolean {
    return settings.get(`record-${picture}`) === true;
  }
}

export const pictures = new Pictures();
