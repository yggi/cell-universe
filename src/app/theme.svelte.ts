// Dark or light (decision 017): dark unless the person picked light; the pick is kept in this browser.
type Mode = 'dark' | 'light';
const KEY = 'cell-universe.theme';

function stored(): Mode {
  try {
    return globalThis.localStorage?.getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

class Theme {
  mode = $state<Mode>(stored());

  constructor() {
    this.apply();
  }

  /** cell-ui's look for a plain view (a waveform, a spectrogram): `flat` on dark, `ink` on light, whose blend multiplies. */
  get look(): string {
    return this.mode === 'dark' ? 'flat' : 'ink';
  }

  /** cell-ui's look for a live trace (a scope, a spectrum): the glowing `amber` on dark. */
  get tube(): string {
    return this.mode === 'dark' ? 'amber' : 'ink';
  }

  toggle(): void {
    this.mode = this.mode === 'dark' ? 'light' : 'dark';
    try {
      globalThis.localStorage?.setItem(KEY, this.mode);
    } catch {
      // kept for this visit only
    }
    this.apply();
  }

  private apply(): void {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = this.mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', this.mode === 'dark' ? '#0a0b0d' : '#f4f5f7');
  }
}

export const theme = new Theme();
