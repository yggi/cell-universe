// The right pane (decision 076, after 017 and 034): four tabs, each one of the bar's icons, the context, the audio, the
// MIDI and the system. An icon opens its tab, or closes the pane when its tab is already showing; which tab and whether the
// pane is open are kept in this browser. A screen with no room for the pane opens it as a drawer.
import { contextFixed } from './layout.svelte';
import { keepText, keptText } from './kept';

export const TABS = ['context', 'audio', 'midi', 'system'] as const;
export type Tab = (typeof TABS)[number];

export const TAB_NAMES: Readonly<Record<Tab, string>> = { context: 'Context', audio: 'Audio', midi: 'MIDI', system: 'System' };

const isTab = (t: unknown): t is Tab => (TABS as readonly unknown[]).includes(t);
/** The tab kept in this browser; the system tab was the log's until it took the build and the way to Settings. */
const keptTab = (): Tab => {
  const t = keptText('side-tab');
  return t === 'log' ? 'system' : isTab(t) ? t : 'context';
};

class Sidebar {
  tab = $state<Tab>(keptTab());
  /** Whether the pane stands beside the view, on a screen with room for it. */
  open = $state(keptText('side-open') !== 'no');
  /** Whether the drawer is open, on a screen without room. */
  drawer = $state(false);

  /** Whether a tab is what the person sees now, the pane standing or the drawer open. */
  showing(tab: Tab): boolean {
    return this.tab === tab && (contextFixed.current ? this.open : this.drawer);
  }

  /** A bar icon pressed: its tab shown, or the pane closed when it already shows. */
  toggle(tab: Tab): void {
    if (this.showing(tab)) return this.close();
    this.show(tab);
  }

  show(tab: Tab): void {
    this.tab = tab;
    keepText('side-tab', tab);
    if (contextFixed.current) this.#setOpen(true);
    else this.drawer = true;
  }

  close(): void {
    if (contextFixed.current) this.#setOpen(false);
    else this.drawer = false;
  }

  #setOpen(on: boolean): void {
    this.open = on;
    keepText('side-open', on ? undefined : 'no');
  }
}

export const sidebar = new Sidebar();
