// What an app tells the person (cell-universe decision 023): a result, a warning or an error, as a toast that leaves on
// its own (an error stays until dismissed), with one action where it helps (Undo, Open); and the last ones kept, to
// read again. An app makes one and hands it to `Toaster` and `NoticeBell`.
export type Tone = 'ok' | 'info' | 'warn' | 'error';

export interface Notice {
  readonly id: number;
  readonly text: string;
  readonly tone: Tone;
  readonly at: Date;
  readonly action?: { readonly label: string; readonly run: () => void | Promise<void> };
}

export interface NoticesOptions {
  /** How many are kept to read again. */
  readonly keep?: number;
  /** How many are shown at once; an older one gives way. */
  readonly shown?: number;
  /** How long each tone stays, in ms; 0 until dismissed. */
  readonly shownFor?: Partial<Record<Tone, number>>;
  /** How long one with an action stays at least, in ms, unless it is an error. */
  readonly withAction?: number;
  /** How long a toast stays once the pointer or focus leaves it, in ms. */
  readonly afterHold?: number;
}

const SHOWN_FOR: Record<Tone, number> = { ok: 5000, info: 5000, warn: 9000, error: 0 };

export class Notices {
  /** Shown now, the newest last. */
  showing = $state<readonly Notice[]>([]);
  /** The last ones, the newest first, for the list in the bar. */
  history = $state<readonly Notice[]>([]);
  /** How many arrived since the list was last opened. */
  unread = $state(0);
  #next = 1;
  #timers = new Map<number, ReturnType<typeof setTimeout>>();
  readonly #keep: number;
  readonly #shown: number;
  readonly #for: Record<Tone, number>;
  readonly #withAction: number;
  readonly #afterHold: number;

  constructor(o: NoticesOptions = {}) {
    this.#keep = o.keep ?? 40;
    this.#shown = o.shown ?? 4;
    this.#for = { ...SHOWN_FOR, ...o.shownFor };
    this.#withAction = o.withAction ?? 9000;
    this.#afterHold = o.afterHold ?? 4000;
  }

  notify(text: string, tone: Tone = 'ok', action?: Notice['action']): Notice {
    const n: Notice = { id: this.#next++, text, tone, at: new Date(), ...(action ? { action } : {}) };
    const gone = this.showing.slice(0, Math.max(0, this.showing.length - (this.#shown - 1)));
    for (const g of gone) this.#forget(g.id);
    this.showing = [...this.showing.slice(gone.length), n];
    this.history = [n, ...this.history].slice(0, this.#keep);
    this.unread++;
    const ms = action && tone !== 'error' ? Math.max(this.#for[tone], this.#withAction) : this.#for[tone];
    if (ms)
      this.#timers.set(
        n.id,
        setTimeout(() => this.dismiss(n.id), ms),
      );
    return n;
  }

  #forget(id: number): void {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
  }

  dismiss(id: number): void {
    this.#forget(id);
    this.showing = this.showing.filter((n) => n.id !== id);
  }

  /** A toast kept while the pointer or focus is on it, and let go after. */
  hold(id: number, held: boolean): void {
    clearTimeout(this.#timers.get(id));
    const n = this.showing.find((x) => x.id === id);
    if (!held && n && n.tone !== 'error')
      this.#timers.set(
        id,
        setTimeout(() => this.dismiss(id), this.#afterHold),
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
