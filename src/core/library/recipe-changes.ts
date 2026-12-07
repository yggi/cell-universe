/**
 * What an edit changes (decision 082): a recipe against the one a page keeps, each edit that differs named with its
 * value before and after in the words a person reads (ms, dB, Hz), so the editor shows what would be saved.
 */
import { EFFECTS, type ChannelPick, type Recipe } from '../format/library';

/** One edit that differs. `key` is the recipe's key, or `effect.<param>` for one of its effect's parameters. */
export interface RecipeChange {
  readonly key: string;
  readonly label: string;
  readonly from: string;
  readonly to: string;
}

const ms = (frames: number, rate: number) => {
  const v = (frames / rate) * 1000;
  return v >= 1000 ? `${(v / 1000).toFixed(3)} s` : `${v.toFixed(1)} ms`;
};
const db = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`);

/** A recipe's channels in words: all, a fold and where it listens, a side, or channels by number (decision 088). */
export function channelsSaid(pick: ChannelPick | undefined, pan?: number): string {
  if (pick === undefined) return 'all';
  if (pick === 'mono') return pan ? `mono, ${pan < 0 ? 'L' : 'R'}${Math.round(Math.abs(pan) * 100)}` : 'mono';
  if (typeof pick === 'string') return pick;
  return pick.length === 1 ? `channel ${pick[0]}` : `channels ${pick.join(' and ')}`;
}

/** The edits `after` makes that `before` does not, in the recipe's order, for a recording of `frames` at `rate`. */
export function recipeChanges(before: Recipe, after: Recipe, frames: number, rate: number): RecipeChange[] {
  const out: RecipeChange[] = [];
  const say = (key: string, label: string, from: string, to: string) => from !== to && out.push({ key, label, from, to });
  say('channels', 'Channels', channelsSaid(before.channels, before.pan), channelsSaid(after.channels, after.pan));
  say('start', 'Start', ms(before.start ?? 0, rate), ms(after.start ?? 0, rate));
  say('end', 'End', ms(Math.min(before.end ?? frames, frames), rate), ms(Math.min(after.end ?? frames, frames), rate));
  say('fadeIn', 'Fade in', before.fadeIn ? ms(before.fadeIn, rate) : 'none', after.fadeIn ? ms(after.fadeIn, rate) : 'none');
  say('fadeOut', 'Fade out', before.fadeOut ? ms(before.fadeOut, rate) : 'none', after.fadeOut ? ms(after.fadeOut, rate) : 'none');
  say('fadeInCurve', 'Fade in curve', before.fadeInCurve ?? 'linear', after.fadeInCurve ?? 'linear');
  say('fadeOutCurve', 'Fade out curve', before.fadeOutCurve ?? 'linear', after.fadeOutCurve ?? 'linear');
  const points = (e: Recipe['envelope']) =>
    e?.length ? `${e.length} point${e.length === 1 ? '' : 's'}, ${db(Math.min(...e.map((p) => p.db)))} to ${db(Math.max(...e.map((p) => p.db)))}` : 'none';
  if (JSON.stringify(before.envelope ?? []) !== JSON.stringify(after.envelope ?? []))
    out.push({ key: 'envelope', label: 'Gain points', from: points(before.envelope), to: points(after.envelope) });
  say('gain', 'Gain', db(before.gain ?? 0), db(after.gain ?? 0));
  say('reverse', 'Reverse', before.reverse ? 'on' : 'off', after.reverse ? 'on' : 'off');
  say('normalise', 'Normalise', before.normalise ? 'on' : 'off', after.normalise ? 'on' : 'off');
  for (const p of EFFECTS) {
    const shown = (v: number | undefined) => (v === undefined ? 'off' : p.unit === 'Hz' ? hz(v) : `${+v.toFixed(2)}${p.unit ? ` ${p.unit}` : ''}`);
    say(`effect.${p.key}`, p.label, shown(before.effect?.[p.key]), shown(after.effect?.[p.key]));
  }
  return out;
}

/** `draft` with the edit at `key` put back as `kept` has it. */
export function revertChange(draft: Recipe, kept: Recipe, key: string): Recipe {
  if (key.startsWith('effect.')) {
    const p = key.slice(7);
    const { [p]: _, ...rest } = draft.effect ?? {};
    const v = kept.effect?.[p];
    const effect = v === undefined ? rest : { ...rest, [p]: v };
    const { effect: _e, ...others } = draft;
    return Object.keys(effect).length ? { ...others, effect } : others;
  }
  if (key === 'channels') {
    const { channels: _c, pan: _p, ...rest } = draft;
    return { ...rest, ...(kept.channels !== undefined ? { channels: kept.channels } : {}), ...(kept.pan !== undefined ? { pan: kept.pan } : {}) };
  }
  const k = key as keyof Recipe;
  const { [k]: _, ...rest } = draft;
  return kept[k] === undefined ? rest : { ...rest, [k]: kept[k] };
}
