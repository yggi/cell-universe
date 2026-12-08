// What lets an agent check what it made (decision 065, decision 057's next step): recordings measured as the suggested
// tags measure them (decision 033), in the features worker, each kept for the session by its file's hash; and how one
// measure moves across them, in the order given or against what was set, so a sweep is checked as its sound moving.
import { isItem, suggestTags, trendOf, said, type Features, type ItemPage } from '../../core';
import { measurable, featuresFor } from '../suggest.svelte';
import { pageNamed } from '../remotes.svelte';
import { open } from './agent-changes';
import type { AgentTool } from './types';

/** The most recordings one call measures. */
export const MAX_MEASURED = 64;

/** The measures, and what each is, as the agent reads them. */
const MEASURES: Record<keyof Features, string> = {
  seconds: 'its length, s',
  peakDb: 'its loudest sample, dBFS',
  loudnessDb: 'the level of its sounding part, dBFS RMS',
  attackMs: 'ms from its first sound to its loudest',
  fallDb: 'dB it falls in the 500 ms after its loudest',
  tailDb: 'its last 50 ms against its loudest, dB',
  sustain: 'the share of it within 10 dB of its loudest, 0–1',
  centroidHz: 'where its energy sits (the spectral centroid), Hz: a low-pass cutoff closing moves it down',
  flatness: 'how noise-like it is, 0 (a sine) to 1 (white noise)',
  lowShare: 'the share of its energy under 150 Hz, 0–1',
  clarity: 'how periodic it is, 0 (noise) to 1 (a sine): the median of its windows’ pitch clarity',
  slopeDb: 'how its spectrum falls, dB an octave: about 0 white noise, −3 pink, −6 brown',
  pitchHz: 'the pitch most of it agrees on, Hz, where it has one',
  clips: 'runs of three or more samples at full scale',
};

const round = (f: Features) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : v]));

const recordingFeatures: AgentTool = {
  name: 'recording_features',
  title: 'Measure recordings',
  description: [
    `Measures recordings (WAV) as the app’s suggested tags do, at most ${MAX_MEASURED} a call: by page, or a crate’s members in its order (run_sequence’s takes keep the order they were made). Each one’s features and the tags they suggest.`,
    '`measure` names one feature to follow across them: its values, and whether it is rising, falling, flat or mixed (Spearman’s ρ) in their order, or against `against`, the values that were set for each (a sweep’s knob values). A filter sweep checks as centroidHz moving with the knob.',
    `The features: ${Object.entries(MEASURES)
      .map(([k, v]) => `${k} (${v})`)
      .join('; ')}.`,
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      pages: { type: 'array', items: { type: 'string' }, description: 'Recordings by page name' },
      crate: { type: 'string', description: 'A crate whose recordings to measure, in its order' },
      measure: { type: 'string', enum: Object.keys(MEASURES), description: 'One feature to follow across them' },
      against: { type: 'array', items: { type: 'number' }, description: 'What was set for each, in the same order, to follow the measure against' },
    },
    additionalProperties: false,
  },
  readOnly: true,
  run: async (args, working) => {
    open();
    const name = (n: unknown) => String(n).replace(/\.md$/, '');
    let names: string[];
    if (typeof args.crate === 'string') {
      const c = pageNamed(name(args.crate));
      if (c?.kind !== 'crate') throw new Error(`No crate ${args.crate}.`);
      names = [...c.members];
    } else if (Array.isArray(args.pages)) names = args.pages.map(name);
    else throw new Error('Name the recordings: `pages`, or a `crate`.');
    if (!names.length) throw new Error('No recordings to measure.');
    if (names.length > MAX_MEASURED) throw new Error(`${names.length} recordings: at most ${MAX_MEASURED} a call.`);
    const pages = names.map((n) => {
      const p = pageNamed(n);
      if (!p) throw new Error(`No page ${n}.`);
      if (!isItem(p) || !measurable(p)) throw new Error(`${n} isn’t a recording with a WAV file to measure.`);
      return p as ItemPage;
    });
    const measured: { page: string; features?: Record<string, unknown>; suggests?: readonly string[]; problem?: string }[] = [];
    const values: (number | undefined)[] = [];
    for (const [i, p] of pages.entries()) {
      working(`Measuring ${p.title} (${i + 1} of ${pages.length})…`);
      const f = await featuresFor(p);
      if (!f) {
        measured.push({ page: p.name, problem: 'its file couldn’t be read or measured' });
        values.push(undefined);
        continue;
      }
      measured.push({ page: p.name, features: round(f), suggests: suggestTags(f).map((s) => `${s.tag} (${s.why})`) });
      values.push(typeof args.measure === 'string' ? (f[args.measure as keyof Features] as number | undefined) : undefined);
    }
    const ok = measured.filter((m) => m.features).length;
    if (typeof args.measure !== 'string') return said(`Measured ${ok} of ${pages.length} recording${pages.length === 1 ? '' : 's'}.`, { measured });
    const against = Array.isArray(args.against) ? args.against.map(Number) : undefined;
    const t = values.some((v) => v === undefined) ? { problem: `${args.measure} wasn’t measured for each` } : trendOf(values as number[], against);
    const how = against ? 'against the values set' : 'in their order';
    return said(
      'problem' in t
        ? `Measured ${ok} of ${pages.length}; ${args.measure}: ${t.problem}.`
        : `Measured ${ok} of ${pages.length}; ${args.measure} is ${t.trend} ${how} (ρ ${t.rho}): ${values.map((v) => Math.round(v! * 10) / 10).join(', ')}.`,
      { measure: args.measure, values, ...('problem' in t ? { problem: t.problem } : t), measured },
    );
  },
};

export const agentFeatures: readonly AgentTool[] = [recordingFeatures];
