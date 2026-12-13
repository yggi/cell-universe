/**
 * A setup's limits (decision 169): a range with `act: limit` held, not only said. Where a control passes through this
 * computer (the patch, decision 095), its message is clamped before it goes on (`StreamClamp`); where a device's own
 * control moves a value past its edge, the edge is sent back within `LIMIT_WITHIN_MS`, at most `LIMIT_PER_SECOND` times
 * a second a value (`nextSendAt`). Only a parameter set by a control change or an NRPN is held; a menu or a program only
 * warns. The feedback case comes from the setup's routes: a mixer's send whose return comes back on a strip holds that
 * strip's send at its silent value (`feedbackLimits`). Pure: messages, states and times come in.
 */

import type { Node, Wire } from './setup';
import type { SetupRange } from '../format/library';
import { follow, messagesFor, type DeviceParameter, type ParameterState } from '../devices/state';
import type { ParameterRange } from './ranges';

/** A value past its edge is sent back within this, ms. */
export const LIMIT_WITHIN_MS = 100;
/** At most this many times a second for each value. */
export const LIMIT_PER_SECOND = 10;
/** How far, in devices passed, a send's way back to its mixer is followed. */
export const LOOP_DEPTH = 4;

/** Whether a parameter can be held: one a control change or an NRPN sets, which a message can send back. */
export const limitable = (p: DeviceParameter): boolean => p.address.kind === 'cc' || p.address.kind === 'nrpn';

/** Whether a range holds its value: `act: limit`, on a parameter that can be held. */
export const holds = (r: ParameterRange): boolean => r.act === 'limit' && limitable(r.parameter);

/** The edge a value is past, where it is past one. */
export function edgeOf(r: Pick<ParameterRange, 'min' | 'max'>, value: number): number | undefined {
  if (r.min !== undefined && value < r.min) return r.min;
  if (r.max !== undefined && value > r.max) return r.max;
  return undefined;
}

/** When the edge of a value last sent back at `last` is sent next, asked at `now`: at once, or once a tenth of a second has passed. */
export const nextSendAt = (last: number | undefined, now: number): number => (last === undefined ? now : Math.max(now, last + 1000 / LIMIT_PER_SECOND));

/** The messages that set a parameter to a value, on its part's channel. */
export const edgeMessages = (parameter: DeviceParameter, value: number, channels: Readonly<Record<string, number>>): number[][] =>
  messagesFor([{ parameter, to: value }], channels);

/**
 * Messages passing through this computer to a device, each clamped to the limits held on it: a message that sets a held
 * parameter past its edge goes on as the messages that set the edge. What a message sets is read as the device's state
 * reads it (an NRPN's selection kept per stream), so whatever the state follows can be clamped.
 */
export class StreamClamp {
  #states = new Map<string, ParameterState>();

  /** The messages to send in place of `data` to `device`. */
  clamp(
    device: string,
    data: ArrayLike<number>,
    parameters: readonly DeviceParameter[],
    channels: Readonly<Record<string, number>>,
    limits: readonly ParameterRange[],
  ): number[][] {
    const held = limits.filter((r) => r.device === device && holds(r));
    if (!held.length) return [Array.from(data)];
    const was = this.#states.get(device) ?? { values: {} };
    const next = follow(was, parameters, data, channels, 'sent', '');
    for (const r of held) {
      const v = next.values[r.parameter.id]?.value;
      if (v === undefined || v === was.values[r.parameter.id]?.value) continue;
      const edge = edgeOf(r, v);
      if (edge === undefined) continue;
      this.#states.set(device, { ...next, values: { ...next.values, [r.parameter.id]: { ...next.values[r.parameter.id]!, value: edge } } });
      return edgeMessages(r.parameter, edge, channels);
    }
    this.#states.set(device, next);
    return [Array.from(data)];
  }
}

/**
 * The limits a setup's routes put on its mixers (decision 169, #234's feedback case): a send that leaves a mixer, passes
 * through up to `LOOP_DEPTH` devices and comes back on one of its strips feeds back from that strip, so that strip's send
 * is held at the mixer's silent value. Only where a driver declares the mixer (decision 099).
 */
export function feedbackLimits(graph: { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] }): SetupRange[] {
  const out: SetupRange[] = [];
  const audio = graph.wires.filter((w) => w.signal === 'audio' && w.via === 'cable');
  for (const m of graph.nodes) {
    const mixer = m.driver?.mixer;
    if (!mixer) continue;
    for (const send of mixer.sends) {
      if (!send.jack) continue;
      const strips = new Set<number>();
      let frontier = audio.filter((w) => w.from === m.id && w.out?.startsWith(`${send.jack}.`));
      const seen = new Set<string>();
      for (let depth = 0; depth <= LOOP_DEPTH && frontier.length; depth++) {
        const next: Wire[] = [];
        for (const w of frontier) {
          if (seen.has(w.key)) continue;
          seen.add(w.key);
          if (w.to === m.id) {
            const st = mixer.strips.find((s) => w.in?.startsWith(`${s.jack}.`));
            if (st) strips.add(st.n);
            continue;
          }
          next.push(...audio.filter((x) => x.from === w.to));
        }
        frontier = next;
      }
      for (const n of [...strips].sort((a, b) => a - b)) {
        const id = mixer.strips.find((s) => s.n === n)?.sends[send.id];
        if (id && !out.some((r) => r.device === m.id && r.parameter === id)) out.push({ device: m.id, parameter: id, max: mixer.off, act: 'limit' });
      }
    }
  }
  return out;
}
