/**
 * A setup's checks (decisions 098 and 139): three tiers, device, wire and interplay, each in three modes, evaluate (what
 * is going on), capture (kept as what should be) and verify (what is, against what was kept). Every check answers the
 * same way: lines in words, each with a verdict on decision 089's wheel, and the worst of them for the check. Pure.
 */

/** What a setup is, how it is wired, and how it plays together (decision 139): run in that order. */
export type CheckTier = 'device' | 'wire' | 'interplay';
export type CheckMode = 'evaluate' | 'capture' | 'verify';

/** Clear (as it should be), look (amber) or warn (red); a check that could not run is blocked. */
export type CheckVerdict = 'clear' | 'look' | 'warn' | 'blocked';

export interface CheckLine {
  readonly verdict: Exclude<CheckVerdict, 'blocked'>;
  readonly says: string;
}

export interface CheckResult {
  readonly tier: CheckTier;
  readonly mode: CheckMode;
  readonly verdict: CheckVerdict;
  readonly lines: readonly CheckLine[];
}

/** The tiers in order, each with what its modes do, in a line. */
export const TIERS: readonly { readonly id: CheckTier; readonly label: string; readonly modes: Readonly<Record<CheckMode, string>> }[] = [
  {
    id: 'device',
    label: 'Device',
    modes: {
      evaluate: 'Every device of the setup online, each the one it says it is, its role found.',
      capture: "Kept as the setup page's devices, and each device's identity on its profile.",
      verify: 'Every device there, each saying it is who it was.',
    },
  },
  {
    id: 'wire',
    label: 'Wire',
    modes: {
      evaluate: 'Every cable, MIDI path, audio route, clock path and chain probed where it should be.',
      capture: "The routes found written to the setup, the clock's path to its page, each device's channel to its profile.",
      verify: 'Every wire checked again, each device heard where the map says.',
    },
  },
  {
    id: 'interplay',
    label: 'Interplay',
    modes: {
      evaluate: 'Everything reacting and sounding as expected: voices played and measured, programs and CCs swept, the clock run.',
      capture: 'Kept as what it should sound and react like.',
      verify: 'Each voice, program and CC against what was kept, the clock heard back.',
    },
  },
];

const RANK: Readonly<Record<CheckVerdict, number>> = { clear: 0, look: 1, warn: 2, blocked: 3 };

/** The worst of some verdicts; clear for none. */
export const worst = (vs: readonly CheckVerdict[]): CheckVerdict => vs.reduce<CheckVerdict>((w, v) => (RANK[v] > RANK[w] ? v : w), 'clear');

/** A check's result from its lines: their worst, the lines most urgent first. */
export function resultOf(tier: CheckTier, mode: CheckMode, lines: readonly CheckLine[]): CheckResult {
  const sorted = [...lines].sort((a, b) => RANK[b.verdict] - RANK[a.verdict]);
  return { tier, mode, verdict: worst(sorted.map((l) => l.verdict)), lines: sorted };
}

/** A check that could not run, and why. */
export const blocked = (tier: CheckTier, mode: CheckMode, why: string): CheckResult => ({ tier, mode, verdict: 'blocked', lines: [{ verdict: 'warn', says: why }] });
