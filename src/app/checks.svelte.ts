// The Checks page's own state (decision 109): the mode shown, the row chosen, the routing probe's options, the audio
// routes an evaluation found that the setup lacks (the routing probe's, and each device's kept profile's), and Verify
// all, which runs every check's verify in tier order and stops at the first that warns, and Evaluate all.
import { isKept } from './host-page';
import { profileRoutes, type CheckMode, type Route } from '../core';
import type { Check, CheckScope, CheckTarget } from './contrib/types';
import { deviceProbe } from './device-probe.svelte';
import { devices } from './devices.svelte';
import { keepText, keptText } from './kept';
import { probe } from './probe.svelte';
import { setups } from './setups.svelte';

const MODES: readonly CheckMode[] = ['evaluate', 'capture', 'verify'];
const routeKey = (r: Pick<Route, 'from' | 'to' | 'signal'> & { readonly out?: string; readonly in?: string }) => `${r.from}>${r.to}:${r.signal}:${r.out ?? ''}:${r.in ?? ''}`;
/** A scope by its page's name, or `plugged` for what is plugged in, as the probe keeps it. */
// the current setup's page, drawn by the app, is what is plugged in, as it was before it had a page
export const scopeKey = (s: CheckScope): string => (s.page && isKept(s.page) ? s.page.name : 'plugged');

class Checks {
  /** The mode shown, kept in this browser. */
  mode = $state<CheckMode>(MODES.find((m) => m === keptText('checks.mode')) ?? 'evaluate');
  /** The row chosen, `<check>:<target>`. */
  chosen = $state<string | null>(null);
  /** The routing probe: whether it sets a mixer, and the scene recalled after ('' every level and send off). */
  useMixer = $state(true);
  scene = $state('');
  /** The title a setup is saved under from what is plugged in. */
  title = $state('');
  /** Whether an evaluation's routes are added to the setup's page as it ends, one change with an Undo; kept in this browser. */
  addFound = $state(keptText('checks.add-found') === 'yes');
  /** Routes the person waved away, by scope. */
  #dismissed = $state<Readonly<Record<string, readonly string[]>>>({});
  /** Evaluate all or Verify all under way: the check at hand, how far along. */
  readying = $state<{ readonly says: string; readonly n: number; readonly of: number; readonly mode: CheckMode } | null>(null);
  /** What Evaluate all or Verify all last said, in a line, and whether all was well. */
  ready = $state<{ readonly says: string; readonly ok: boolean; readonly mode: CheckMode } | null>(null);
  #stop = false;

  setMode(m: CheckMode) {
    this.mode = m;
    keepText('checks.mode', m);
  }
  setAddFound(on: boolean) {
    this.addFound = on;
    keepText('checks.add-found', on ? 'yes' : undefined);
  }

  /**
   * The audio routes an evaluation found that a setup lacks: the routing probe's last, where it was of this setup, and
   * those each device's kept profile shows; less those the person waved away.
   */
  found(s: CheckScope): readonly Route[] {
    const key = scopeKey(s);
    const has = s.setup.routes;
    const out: Route[] = [];
    const add = (r: Route) => {
      if (![...has, ...out].some((x) => x.from === r.from && x.to === r.to && x.signal === r.signal)) out.push(r);
    };
    if (probe.of === key) for (const r of probe.proposals) add(r);
    for (const name of s.setup.devices) {
      const page = devices.pages().find((p) => p.name === name);
      const kept = page && deviceProbe.kept(page);
      if (kept) for (const r of profileRoutes(kept.profile, kept.taps, [...has, ...out])) if (s.setup.devices.includes(r.to)) add(r);
    }
    const gone = new Set(this.#dismissed[key] ?? []);
    return out.filter((r) => !gone.has(routeKey(r)));
  }
  dismiss(s: CheckScope, routes: readonly Route[]) {
    const key = scopeKey(s);
    this.#dismissed = { ...this.#dismissed, [key]: [...(this.#dismissed[key] ?? []), ...routes.map(routeKey)] };
  }
  /** The routes found written to the setup's page, one change with an Undo. */
  async add(s: CheckScope, routes: readonly Route[] = this.found(s)): Promise<boolean> {
    if (!s.page || !routes.length) return false;
    const ok = await setups.addRoutes(s.page, routes);
    if (probe.of === scopeKey(s)) probe.proposals = probe.proposals.filter((r) => !routes.includes(r));
    return !!ok;
  }

  /**
   * Every check's run of a mode in tier order (decision 098 §5's Ready, from what is built; Evaluate all, decision 158):
   * each that can run here runs; a verify whose result warns or is blocked stops the rest, said with where, while an
   * evaluation runs on past it, since seeing what is going on is its point.
   */
  async runAll(s: CheckScope, all: readonly { readonly check: Check; readonly target: CheckTarget }[], mode: 'evaluate' | 'verify' = 'verify'): Promise<void> {
    if (this.readying) return;
    // a target run on demand alone (a known device's probe, decision 158) is left out of an evaluation of all
    const rows = all.filter(({ check, target }) => check.modes[mode]?.run && !check.modes[mode].blocked?.(s, target) && !(mode === 'evaluate' && target.onDemand));
    const done = mode === 'verify' ? 'verified' : 'evaluated';
    this.#stop = false;
    this.ready = null;
    let looks = 0;
    try {
      for (let i = 0; i < rows.length; i++) {
        if (this.#stop) {
          this.ready = { says: 'Stopped.', ok: false, mode };
          return;
        }
        const { check, target } = rows[i]!;
        const what = target.label === check.label ? check.label : `${check.label}: ${target.label}`;
        this.readying = { says: what, n: i + 1, of: rows.length, mode };
        this.chosen = `${check.id}:${target.key}`;
        await check.modes[mode]!.run?.(s, target);
        const r = check.result(s, target, mode);
        const err = check.error?.(s, target);
        if (mode === 'evaluate') {
          if (err || !r || r.verdict !== 'clear') looks++;
          continue;
        }
        if (err || !r || r.verdict === 'warn' || r.verdict === 'blocked') {
          this.ready = { says: `${what} ${err ? `could not run: ${err}` : r ? 'warns: see what it says.' : 'said nothing.'}`, ok: false, mode };
          return;
        }
      }
      this.ready = !rows.length
        ? { says: mode === 'verify' ? 'Nothing to verify yet: evaluate and capture first.' : 'Nothing here can be evaluated.', ok: false, mode }
        : looks
          ? { says: `All ${rows.length} ${done}; ${looks} want${looks === 1 ? 's' : ''} a look.`, ok: false, mode }
          : { says: `All ${rows.length} ${done}.`, ok: true, mode };
    } finally {
      this.readying = null;
    }
  }
  stopAll() {
    this.#stop = true;
  }
}

export const checks = new Checks();
