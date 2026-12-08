// A recording's features kept in this browser by its file's hash (decisions 033 and 101): what `featuresFor` reads
// before measuring and keeps after, so a page, the batch pass or the atlas measures nothing twice, this visit or the next.
import { SvelteMap } from 'svelte/reactivity';
import type { Features, ItemPage } from '../core';
import { keepJson, keptJson } from './kept';

const KEY = 'features';
/** Bumped when `Features` gains or changes a measure, so what was kept before is measured again. */
const VERSION = 3;
const MAX_KEPT = 5000;
const FIELDS = [
  'seconds',
  'peakDb',
  'loudnessDb',
  'attackMs',
  'fallDb',
  'tailDb',
  'sustain',
  'centroidHz',
  'flatness',
  'lowShare',
  'clarity',
  'slopeDb',
  'pitchHz',
  'clips',
] as const;

// a feature kept as a row of numbers in FIELDS' order, −∞ (silence) and an absent pitch as null
const pack = (f: Features): (number | null)[] => FIELDS.map((k) => (typeof f[k] === 'number' && Number.isFinite(f[k]) ? Math.round(f[k] * 1e4) / 1e4 : null));
function unpack(row: unknown): Features | undefined {
  if (!Array.isArray(row) || row.length !== FIELDS.length) return undefined;
  const o: Record<string, number> = {};
  FIELDS.forEach((k, i) => {
    const v = row[i];
    if (typeof v === 'number') o[k] = v;
    else if (k !== 'pitchHz') o[k] = -Infinity;
  });
  return o as unknown as Features;
}

/** By hash: features, or null when the file couldn't be measured. */
export const known = new SvelteMap<string, Features | null>();
const rows: Record<string, (number | null)[]> = {};
{
  const kept = keptJson(KEY) as { v?: number; f?: Record<string, unknown> } | undefined;
  if (kept?.v === VERSION && kept.f)
    for (const [hash, row] of Object.entries(kept.f)) {
      const f = unpack(row);
      if (f) (known.set(hash, f), (rows[hash] = row as (number | null)[]));
    }
}
let saving: ReturnType<typeof setTimeout> | undefined;
function keep(hash: string, f: Features): void {
  rows[hash] = pack(f);
  clearTimeout(saving);
  saving = setTimeout(() => {
    const keys = Object.keys(rows);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_KEPT))) delete rows[k];
    keepJson(KEY, { v: VERSION, f: rows });
  }, 1000);
}

/** The features kept for a recording's file, by its hash, if any: what `featuresFor` reads before measuring. */
export const keptFeatures = (page: ItemPage): Features | undefined => (page.hash ? (known.get(page.hash) ?? undefined) : undefined);
/** Keeps a recording's features once measured, and its shade (decision 101). */
export function keepFeatures(page: ItemPage, f: Features | undefined, shade?: Uint8Array): void {
  if (!page.hash) return;
  if (shade) keepShade(page.hash, shade);
  known.set(page.hash, f ?? null);
  if (f) keep(page.hash, f);
}

// a recording's shade (decision 101), kept beside its features by hash: its columns' hue and strength, as base64
const SHADES = 'shades';
const MAX_SHADES = 3000;
/** By hash: a shade, two bytes a column. */
export const shades = new SvelteMap<string, Uint8Array>();
const shadeText: Record<string, string> = {};
{
  const kept = keptJson(SHADES) as { v?: number; s?: Record<string, unknown> } | undefined;
  if (kept?.v === VERSION && kept.s)
    for (const [hash, b64] of Object.entries(kept.s))
      if (typeof b64 === 'string')
        try {
          shades.set(
            hash,
            Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)),
          );
          shadeText[hash] = b64;
        } catch {
          // not base64: measured again when asked
        }
}
let savingShades: ReturnType<typeof setTimeout> | undefined;
function keepShade(hash: string, shade: Uint8Array): void {
  shades.set(hash, shade);
  shadeText[hash] = btoa(String.fromCharCode(...shade));
  clearTimeout(savingShades);
  savingShades = setTimeout(() => {
    const keys = Object.keys(shadeText);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_SHADES))) delete shadeText[k];
    keepJson(SHADES, { v: VERSION, s: shadeText });
  }, 1000);
}
