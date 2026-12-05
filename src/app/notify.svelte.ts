// What the app tells the person (decision 023): a result, a warning or an error, as a toast that leaves on its own (an
// error stays until dismissed), with one action where it helps (Undo, Open); and the last ones kept, to read again.
export type Tone = 'ok' | 'info' | 'warn' | 'error';

export interface Notice {
  readonly id: number;
  readonly text: string;
  readonly tone: Tone;
  readonly at: Date;
  readonly action?: { readonly label: string; readonly run: () => void | Promise<void> };
}

const KEEP = 40;
const SHOWN_FOR: Record<Tone, number> = { ok: 5000, info: 5000, warn: 9000, error: 0 };

class Notices {
  /** Shown now, the newest last. */
  showing = $state<readonly Notice[]>([]);
  /** The last ones, the newest first, for the list in the bar. */
  history = $state<readonly Notice[]>([]);
  /** How many arrived since the list was last opened. */
  unread = $state(0);
  #next = 1;
  #timers = new Map<number, ReturnType<typeof setTimeout>>();

  notify(text: string, tone: Tone = 'ok', action?: Notice['action']): Notice {
    const n: Notice = { id: this.#next++, text, tone, at: new Date(), ...(action ? { action } : {}) };
    this.showing = [...this.showing.slice(-3), n];
    this.history = [n, ...this.history].slice(0, KEEP);
    this.unread++;
    const ms = action && tone !== 'error' ? Math.max(SHOWN_FOR[tone], 9000) : SHOWN_FOR[tone];
    if (ms)
      this.#timers.set(
        n.id,
        setTimeout(() => this.dismiss(n.id), ms),
      );
    return n;
  }

  dismiss(id: number): void {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
    this.showing = this.showing.filter((n) => n.id !== id);
  }

  /** A toast kept while the pointer or focus is on it, and let go after. */
  hold(id: number, held: boolean): void {
    clearTimeout(this.#timers.get(id));
    const n = this.showing.find((x) => x.id === id);
    if (!held && n && n.tone !== 'error')
      this.#timers.set(
        id,
        setTimeout(() => this.dismiss(id), 4000),
      );
  }

  async act(n: Notice): Promise<void> {
    this.dismiss(n.id);
    await n.action?.run();
  }

  read(): void {
    this.unread = 0;
  }

  clear(): void {
    this.history = [];
    this.unread = 0;
  }
}

export const notices = new Notices();
export const notify = (text: string, tone?: Tone, action?: Notice['action']) => notices.notify(text, tone, action);
