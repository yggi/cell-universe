/**
 * A setup's checks (decision 098): three tiers, connection, routing and sound, each in three modes, evaluate (what is
 * going on), capture (kept as what should be) and verify (what is, against what was kept). Every check answers the
 * same way: lines in words, each with a verdict on decision 089's wheel, and the worst of them for the check. Pure.
 */

/** A setup's tiers, its clock between its routing and its sound (decision 109), and the level below them: one device (decision 101). */
export type CheckTier = 'connection' | 'routing' | 'clock' | 'sound' | 'device';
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
    id: 'connection',
    label: 'Connection',
    modes: {
      evaluate: 'The devices online and their wires, probed over MIDI and listened to.',
      capture: "Kept as the setup page's devices and routes.",
      verify: 'Every device of the setup there, every wire checked.',
    },
  },
  {
    id: 'routing',
    label: 'Routing',
    modes: {
      evaluate: 'Each device played and heard on the channels it reaches; each send raised to find where it returns.',
      capture: 'The routes found written to the setup; the map kept.',
      verify: 'Each device heard again where the map says.',
    },
  },
  {
    id: 'clock',
    label: 'Clock',
    modes: {
      evaluate: 'Where the clock goes from its leader, and what stands in its way.',
      capture: "The app's clock kept as the setup's: who leads, who follows, its tempo.",
      verify: 'Each follower that passes the clock on sent Start, 96 clocks and Stop, and heard back.',
    },
  },
  {
    id: 'sound',
    label: 'Sound',
    modes: {
      evaluate: 'Each voice played note by note and measured.',
      capture: 'Each note kept as what it should sound like.',
      verify: 'Each note against what was kept.',
    },
  },
  {
    id: 'device',
    label: 'Device',
    modes: {
      evaluate: 'One device asked who it is, played or played through, its programs switched and its CCs swept, its sound heard.',
      capture: 'Kept as its profile: where it sounds, what passes through it, which programs and CCs change it.',
      verify: 'A short probe against its profile: the same device, behaving the same way.',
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
