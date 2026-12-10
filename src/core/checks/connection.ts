/**
 * A setup's devices and wires (decisions 048, 098 and 139): its devices online, the Device tier; every wire of it by its
 * state now, the Wire tier, and checked this session when verified. Their capture is the setup page itself, saved as the
 * Setups view saves it. Pure: wires, what is plugged in and the session's checks in; a result out.
 */
import { stateOf, type Plugged, type Wire, type WireCheck, type WireState } from '../setups/setup';
import { resultOf, type CheckLine, type CheckResult, type CheckMode } from './tiers';

/** The wires by their state. */
export function wireStates(wires: readonly Wire[], plugged: Plugged, checks: Readonly<Record<string, WireCheck>>): Record<WireState, Wire[]> {
  const out: Record<WireState, Wire[]> = { absent: [], unverified: [], verified: [], failed: [] };
  for (const w of wires) out[stateOf(w, plugged, checks[w.key])].push(w);
  return out;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

interface SetupWires {
  readonly devices: readonly string[];
  readonly wires: readonly Wire[];
  readonly plugged: Plugged;
  readonly checks: Readonly<Record<string, WireCheck>>;
  readonly title: (node: string) => string;
}

const away = (o: Pick<SetupWires, 'devices' | 'plugged'>) => o.devices.filter((n) => !(o.plugged.midi(n) || o.plugged.audioIn(n) || o.plugged.audioOut(n)));

/** A setup's devices, the Device tier: each of them not online a warning. */
export function devicesCheck(mode: Extract<CheckMode, 'evaluate' | 'verify'>, o: Pick<SetupWires, 'devices' | 'plugged' | 'title'>): CheckResult {
  const gone = away(o);
  const here = o.devices.length - gone.length;
  const lines: CheckLine[] = [];
  if (gone.length) lines.push({ verdict: 'warn', says: `Not plugged in: ${gone.map(o.title).join(', ')}.` });
  if (here) lines.push({ verdict: 'clear', says: `${plural(here, 'device')} plugged in.` });
  if (!o.devices.length) lines.push({ verdict: 'look', says: 'No devices: nothing of this setup is plugged in or declared.' });
  return resultOf('device', mode, lines);
}

/**
 * A setup's wires, the Wire tier: a wire failed or absent is a warning; one not checked yet is to look at in `verify`
 * (a capture promised it works), only said in `evaluate`. A wire to a device not plugged in is the Device tier's.
 */
export function wiresCheck(mode: Extract<CheckMode, 'evaluate' | 'verify'>, o: SetupWires): CheckResult {
  const lines: CheckLine[] = [];
  const gone = away(o);
  const by = wireStates(o.wires, o.plugged, o.checks);
  const words = (ws: readonly Wire[]) => ws.map((w) => `${o.title(w.from)} → ${o.title(w.to)} (${w.signal})`).join('; ');
  if (by.failed.length) lines.push({ verdict: 'warn', says: `${plural(by.failed.length, 'wire')} failed: ${words(by.failed)}.` });
  const absent = by.absent.filter((w) => !gone.includes(w.from) && !gone.includes(w.to));
  if (absent.length) lines.push({ verdict: 'warn', says: `${plural(absent.length, 'wire')} absent: ${words(absent)}.` });
  if (by.unverified.length)
    lines.push({ verdict: mode === 'verify' ? 'look' : 'clear', says: `${plural(by.unverified.length, 'wire')} not checked yet: ${words(by.unverified)}.` });
  if (by.verified.length) lines.push({ verdict: 'clear', says: `${plural(by.verified.length, 'wire')} checked and working.` });
  if (!o.wires.length) lines.push({ verdict: 'look', says: 'No wires: nothing of this setup is plugged in or declared.' });
  return resultOf('wire', mode, lines);
}
