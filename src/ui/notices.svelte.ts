// What an app tells the person (cell-universe decision 023): a result, a warning or an error, as a toast that leaves on
// its own (an error stays until dismissed), with one action where it helps (Undo, Open); and the last ones kept, to
// read again. An app makes one and hands it to `Toaster` and `NoticeList`.
export type Tone = 'ok' | 'info' | 'warn' | 'error';

export interface Notice {
  readonly id: number;
  readonly text: string;
  readonly tone: Tone;
  readonly at: Date;
  readonly action?: { readonly label: string; readonly run: () => void | Promise<void> };
  /** How many times it was said while it was showing, from 1. */
  readonly times?: number;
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
  /** How many that stay until dismissed are shown at once; a newer one takes an older one's place (it stays in the history). */
  readonly sticky?: number;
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
  readonly #sticky: number;

  constructor(o: NoticesOptions = {}) {
    this.#keep = o.keep ?? 40;
    this.#shown = o.shown ?? 4;
    this.#for = { ...SHOWN_FOR, ...o.shownFor };
    this.#withAction = o.withAction ?? 9000;
    this.#afterHold = o.afterHold ?? 4000;
    this.#sticky = o.sticky ?? 1;
  }

  notify(text: string, tone: Tone = 'ok', action?: Notice['action']): Notice {
    // the same said again while it shows is one toast, counted, not a stack of them
    const same = this.showing.find((x) => x.text === text && x.tone === tone);
    if (same) this.#forget(same.id);
    const n: Notice = { id: this.#next++, text, tone, at: new Date(), ...(action ? { action } : {}), ...(same ? { times: (same.times ?? 1) + 1 } : {}) };
    let rest = this.showing.filter((x) => x !== same);
    // those that stay until dismissed never pile up: the newest take the older ones' places
    if (!this.#for[tone]) {
      const sticky = rest.filter((x) => !this.#for[x.tone]);
      for (const g of sticky.slice(0, Math.max(0, sticky.length - (this.#sticky - 1)))) {
        this.#forget(g.id);
        rest = rest.filter((x) => x !== g);
      }
    }
    const gone = rest.slice(0, Math.max(0, rest.length - (this.#shown - 1)));
    for (const g of gone) this.#forget(g.id);
    this.showing = [...rest.slice(gone.length), n];
    this.history = same ? [n, ...this.history.filter((x) => x.id !== same.id)].slice(0, this.#keep) : [n, ...this.history].slice(0, this.#keep);
    if (!same) this.unread++;
    const ms = action && tone !== 'error' ? Math.max(this.#for[tone], this.#withAction) : this.#for[tone];
    if (ms)
      this.#timers.set(
        n.id,
        setTimeout(() => this.dismiss(n.id), ms),
      );
    return n;
  }

  /** The tone of the worst unread notice, or nothing when none is unread. */
  get worstUnread(): Tone | undefined {
    const order: Tone[] = ['error', 'warn', 'info', 'ok'];
    const fresh = this.history.slice(0, this.unread);
    return order.find((t) => fresh.some((n) => n.tone === t));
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
