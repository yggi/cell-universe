// What asks for attention (decision 175): the conditions the providers declare, held now, and the moments they began
// and ended, the newest first. Each view lights what it draws for a subject from here: the status grid's tile, the
// setup's plate, the tree's row, and the History lists the moments. Kept for this visit alone, as the changes are.
import { untrack } from 'svelte';
import { attentions, type Attention } from '../contrib';
import { fresh, KEPT, momentsBetween, type Moment } from './moments';

const WORST = { normal: 0, live: 1, look: 2, warn: 3 } as const;

class Attentions {
  /** The conditions held now, as last seen while watched. */
  now = $state.raw<readonly Attention[]>([]);
  /** The moments, the newest first. */
  moments = $state.raw<readonly Moment[]>([]);
  /** The time the moments are fresh by, moved on each second while one is. */
  clock = $state(Date.now());
  #held: readonly Attention[] | undefined;
  #last = new Map<string, number>();
  #tick: ReturnType<typeof setInterval> | undefined;

  /** Watches the conditions, a moment for each begun and ended; a function that stops. The first look is what holds, no moment. */
  watch(): () => void {
    return $effect.root(() => {
      $effect(() => {
        const now = attentions();
        untrack(() => this.#see(now));
      });
      return () => clearInterval(this.#tick);
    });
  }

  #see(now: readonly Attention[]): void {
    const before = this.#held;
    this.#held = now;
    this.now = now;
    if (!before) return;
    const at = Date.now();
    const said = momentsBetween(before, now, at, this.#last);
    if (!said.length) return;
    for (const m of said) this.#last.set(m.subject ?? m.key, at);
    this.moments = [...said, ...this.moments].slice(0, KEPT);
    this.clock = at;
    if (!this.#tick)
      this.#tick = setInterval(() => {
        this.clock = Date.now();
        if (!this.moments.some((m) => fresh(m, this.clock))) {
          clearInterval(this.#tick);
          this.#tick = undefined;
        }
      }, 1000);
  }

  /** The moments still said now. */
  get fresh(): readonly Moment[] {
    return this.moments.filter((m) => fresh(m, this.clock));
  }

  /**
   * The newest fresh moment about a subject (a page's name), or lighting a tile, or of a condition by its key; with
   * `role` too, only one about that role of the subject's device (decision 177).
   */
  freshFor(o: { readonly subject?: string; readonly lamp?: string; readonly key?: string; readonly role?: string }): Moment | undefined {
    if (o.role !== undefined) return this.fresh.find((m) => m.subject === o.subject && m.role === o.role);
    return this.fresh.find((m) => (o.subject !== undefined && m.subject === o.subject) || (o.lamp !== undefined && m.lamp === o.lamp) || (o.key !== undefined && m.key === o.key));
  }

  /** The worst lasting condition about a subject, look or warn, with what it says; with `role`, about that role alone. */
  lasting(subject: string, role?: string): Attention | undefined {
    return this.now
      .filter((a) => a.subject === subject && (role === undefined || a.role === role) && (a.tone === 'look' || a.tone === 'warn'))
      .sort((a, b) => WORST[b.tone] - WORST[a.tone])[0];
  }

  /** The moments about a page and what is under it, or all. */
  under(name?: string): readonly Moment[] {
    return name === undefined ? this.moments : this.moments.filter((m) => m.subject === name || m.subject?.startsWith(`${name}/`));
  }
}

export const attention = new Attentions();
