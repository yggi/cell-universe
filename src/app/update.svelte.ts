// The app kept up to date without a manual refresh (cell-universe#60: an installed app has no refresh, and the shell no
// longer scrolls to pull one). The build says what it is (`BUILD_ID`, and `version.json` beside it); the open app asks
// for `version.json` when it comes back to the front and every 10 minutes. A newer build is said with a Reload, and taken
// by itself as soon as the app is out of sight or back in front with nothing going on: nothing playing, recording,
// reading, pulling, working or asked. Reload is also in the palette and in the log tab, for any time.
import { BUILD_ID } from './build';
import { devices } from './devices.svelte';
import { dialogs } from './dialogs.svelte';
import { notify } from './notify.svelte';
import { playback } from './playback.svelte';
import { recorder } from './record.svelte';
import { session } from './session.svelte';

const EVERY_MS = 10 * 60 * 1000;

class Update {
  /** This build, as the bundle says. */
  readonly build: string = BUILD_ID;
  /** A newer build found on the server, if any. */
  newer = $state<string | undefined>(undefined);
  #said = false;

  /** Whether reloading now would cut nothing short. */
  get idle(): boolean {
    return !playback.now && !playback.preparing && recorder.mode === 'preview' && !devices.reading && !devices.pull && !session.busy && !dialogs.open;
  }

  /** Asks the server which build it serves; true when it is a newer one. */
  async check(): Promise<boolean> {
    if (!import.meta.env.PROD) return false;
    try {
      const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) return false;
      const { build } = (await r.json()) as { build?: string };
      if (build && build !== this.build) this.newer = build;
    } catch {
      // offline: the build we have is the one to use
    }
    if (this.newer && !this.#said) {
      this.#said = true;
      notify('A new version of the app is ready.', 'info', { label: 'Reload', run: () => this.reload() });
    }
    return !!this.newer;
  }

  reload(): void {
    location.reload();
  }

  /** Watches for a newer build; a function that stops. */
  watch(): () => void {
    const look = async () => {
      if ((await this.check()) && this.idle) this.reload();
    };
    const onVisible = () => void look();
    document.addEventListener('visibilitychange', onVisible);
    addEventListener('focus', onVisible);
    const t = setInterval(() => void this.check(), EVERY_MS);
    void this.check();
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      removeEventListener('focus', onVisible);
      clearInterval(t);
    };
  }
}

export const update = new Update();
