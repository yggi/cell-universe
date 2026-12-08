/**
 * The connection tier (decisions 048 and 098): evaluated, every wire of the setup by its state now; verified, a saved
 * setup's devices all there and every wire of it checked this session. Its capture is the setup page itself, saved as
 * the Setups view saves it. Pure: wires, what is plugged in and the session's checks in; a result out.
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

/**
 * A setup's connections, as one result: a device of it not online or a wire failed is a warning; a wire not checked yet
 * is to look at in `verify` (a capture promised it works), only said in `evaluate`.
 */
export function connectionCheck(
  mode: Extract<CheckMode, 'evaluate' | 'verify'>,
  o: {
    readonly devices: readonly string[];
    readonly wires: readonly Wire[];
    readonly plugged: Plugged;
    readonly checks: Readonly<Record<string, WireCheck>>;
    readonly title: (node: string) => string;
  },
): CheckResult {
  const lines: CheckLine[] = [];
  const online = (n: string) => o.plugged.midi(n) || o.plugged.audioIn(n) || o.plugged.audioOut(n);
  const away = o.devices.filter((d) => !online(d));
  if (away.length) lines.push({ verdict: 'warn', says: `Not plugged in: ${away.map(o.title).join(', ')}.` });
  const by = wireStates(o.wires, o.plugged, o.checks);
  const words = (ws: readonly Wire[]) => ws.map((w) => `${o.title(w.from)} → ${o.title(w.to)} (${w.signal})`).join('; ');
  if (by.failed.length) lines.push({ verdict: 'warn', says: `${plural(by.failed.length, 'wire')} failed: ${words(by.failed)}.` });
  const absent = by.absent.filter((w) => !away.includes(w.from) && !away.includes(w.to));
  if (absent.length) lines.push({ verdict: 'warn', says: `${plural(absent.length, 'wire')} absent: ${words(absent)}.` });
  if (by.unverified.length)
    lines.push({ verdict: mode === 'verify' ? 'look' : 'clear', says: `${plural(by.unverified.length, 'wire')} not checked yet: ${words(by.unverified)}.` });
  if (by.verified.length) lines.push({ verdict: 'clear', says: `${plural(by.verified.length, 'wire')} checked and working.` });
  if (!o.wires.length && !away.length) lines.push({ verdict: 'look', says: 'No wires: nothing of this setup is plugged in or declared.' });
  return resultOf('connection', mode, lines);
}
