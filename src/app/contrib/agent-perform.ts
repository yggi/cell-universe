// What an agent may perform through the bridge (decision 069, as decisions 063 and 065 let it play a device): a score's
// parts and the voices there are to put them on read; a score performed as the person last did, as a kept performance
// is, or with the voices the agent gives, moved, at a tempo and a swing, looping or not, as the app's one playback the
// person sees in the bar and stops there (decision 067); what plays stopped; a performance kept as a page, a change in
// the library's one history the person can undo (decision 062). Only notes are sent to a device (decision 020).
import {
  TRANSPOSE_RANGE,
  isItem,
  performanceOf,
  plainPerformance,
  readMidi,
  said,
  scorePartsOf,
  isPerformancePage,
  type ItemPage,
  type LibraryPage,
  type MidiFile,
  type Performance,
  type ScorePart,
  type Schema,
} from '../../core';
import type { Choice } from '../../core/perform/performance';
import { fileOf } from '../page-file';
import { lastPerformance, perform, performancePlan, performancesOf } from '../perform.svelte';
import { playback } from '../playback.svelte';
import { pageNamed } from '../remotes.svelte';
import { offered, targets as declared, type AuditionTarget } from '../targets.svelte';
import { agentChange, open } from './agent-changes';
import type { AgentTool } from './types';

/** A score's page by name, or why not. */
function scoreNamed(name: string): ItemPage {
  const p = pageNamed(String(name).replace(/\.md$/, ''));
  if (!p) throw new Error(`No page ${name}: library_query with \`scores\` lists them.`);
  if (!isItem(p) || p.kind !== 'score' || p.format !== 'midi') throw new Error(`${p.name} is no MIDI score.`);
  return p;
}

/** A kept performance's page by name, and its score's. */
function keptNamed(name: string): { readonly kept: LibraryPage; readonly score: ItemPage } {
  const p = pageNamed(String(name).replace(/\.md$/, ''));
  if (!p || !isPerformancePage(p)) throw new Error(`${name} is no kept performance: score_parts lists a score's.`);
  const source = p.source && 'page' in p.source ? p.source.page : undefined;
  if (!source) throw new Error(`${p.name} names no score.`);
  return { kept: p, score: scoreNamed(source) };
}

async function scoreFile(page: ItemPage): Promise<MidiFile> {
  const f = readMidi(await fileOf(page));
  if ('problem' in f) throw new Error(`${page.name} can’t be read: ${f.problem}.`);
  return f;
}

const partShown = (p: ScorePart) => ({ id: p.id, label: p.label, notes: p.notes, range: p.range, drums: p.drums });
const targetShown = (t: AuditionTarget) => ({
  id: t.id,
  label: t.label,
  belongs: t.group,
  heard: t.kind === 'midi' ? 'sent to the device' : t.kind === 'cells' ? 'rendered by cells, heard on the app’s output' : 'this browser’s synth, heard on the app’s output',
  plays: t.role,
  ...(t.channel ? { channel: t.channel } : {}),
  ...(t.about ? { about: t.about } : {}),
});
const performanceShown = (p: Performance) => ({
  voices: p.voicings.map((v) => ({
    part: v.part,
    to: v.to,
    ...(v.transpose ? { transpose: v.transpose } : {}),
    ...(v.knobs ? { knobs: v.knobs } : {}),
    ...(v.chosen ? { chosen: v.chosen } : {}),
    ...(v.sweeps ? { swept: Object.entries(v.sweeps).map(([k, w]) => `${k}: ${w.values.length} steps of ${w.step}`) } : {}),
  })),
  transpose: p.transpose,
  tempo: p.tempo,
  swing: p.swing,
  loop: p.loop,
});

/** What the agent asked of a performance, over `from`: each value checked, a wrong one said with what would do. */
function asked(args: Readonly<Record<string, unknown>>, from: Performance, parts: readonly ScorePart[], list: readonly AuditionTarget[]): Performance {
  const num = (key: string, lo: number, hi: number, int: boolean): number | undefined => {
    const v = args[key];
    if (v === undefined) return undefined;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v)))
      throw new Error(`${key} is ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}.`);
    return v;
  };
  let voicings = from.voicings;
  if (args.voices !== undefined) {
    if (!Array.isArray(args.voices)) throw new Error('voices is a list of { part, to, transpose?, knobs?, chosen? }.');
    voicings = args.voices.map((v: unknown, i) => {
      const { part, to, transpose, knobs, chosen } = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
      if (!parts.some((p) => p.id === part)) throw new Error(`voices[${i}].part is ${JSON.stringify(part)}: the score’s parts are ${parts.map((p) => p.id).join(', ')}.`);
      if (!list.some((t) => t.id === to))
        throw new Error(`voices[${i}].to is ${JSON.stringify(to)}, which is no voice here: score_parts lists them (${list.map((t) => t.id).join(', ')}).`);
      if (transpose !== undefined && (typeof transpose !== 'number' || !Number.isInteger(transpose) || Math.abs(transpose) > TRANSPOSE_RANGE))
        throw new Error(`voices[${i}].transpose is whole semitones from −${TRANSPOSE_RANGE} to ${TRANSPOSE_RANGE}.`);
      if (knobs !== undefined && (!knobs || typeof knobs !== 'object' || Array.isArray(knobs) || Object.values(knobs).some((x) => typeof x !== 'number' || !(x >= 0 && x <= 1))))
        throw new Error(`voices[${i}].knobs is a knob's name to a share from 0 to 1, on an instrument of cells or a device's voice (decisions 105 and 117).`);
      if (
        chosen !== undefined &&
        (!chosen ||
          typeof chosen !== 'object' ||
          Array.isArray(chosen) ||
          Object.values(chosen).some((x) => !(typeof x === 'number' && Number.isInteger(x)) && typeof x !== 'string'))
      )
        throw new Error(`voices[${i}].chosen is a choice's name to the choice as the device labels it, on a device's voice (its patch: 6; decision 119).`);
      const k = knobs as Record<string, number> | undefined;
      const c = chosen as Record<string, Choice> | undefined;
      // (a voice's sweeps, kept from a take (decision 124), stay on it where the agent names it again and sets no knob of theirs)
      const was = from.voicings.find((x) => x.part === part && x.to === to)?.sweeps;
      const w = was ? Object.fromEntries(Object.entries(was).filter(([n]) => !(k && n in k))) : undefined;
      return {
        part: String(part),
        to: String(to),
        ...(transpose ? { transpose } : {}),
        ...(k && Object.keys(k).length ? { knobs: k } : {}),
        ...(c && Object.keys(c).length ? { chosen: c } : {}),
        ...(w && Object.keys(w).length ? { sweeps: w } : {}),
      };
    });
  }
  const loop = args.loop === undefined ? from.loop : args.loop === true;
  return {
    voicings,
    transpose: num('transpose', -TRANSPOSE_RANGE, TRANSPOSE_RANGE, true) ?? from.transpose,
    tempo: num('tempo', 0.25, 4, false) ?? from.tempo,
    swing: num('swing', 0.5, 0.75, false) ?? from.swing,
    loop,
  };
}

const how: { readonly [name: string]: Schema } = {
  voices: {
    type: 'array',
    description: 'Each part on its voices: one entry a voice, a part on several voices by several entries, a part with none not played. Replaces the voices it starts from.',
    items: {
      type: 'object',
      properties: {
        part: { type: 'string', description: 'A part’s id, as score_parts gives it (track:channel, e.g. 1:0)' },
        to: { type: 'string', description: 'A voice’s id, as score_parts gives it' },
        transpose: { type: 'integer', description: `This voice moved by semitones, −${TRANSPOSE_RANGE} to ${TRANSPOSE_RANGE} (12 an octave, 7 a fifth); drums stay as written` },
        knobs: {
          type: 'object',
          description:
            'On an instrument of cells: its knobs, each a share from 0 to 1 by its name (its page’s optional parameters, e.g. cutoff); one left out rests at its default. On a device’s voice: its driver’s sound parameters swept over a range (e.g. synth2_cutoff)',
          additionalProperties: true,
        },
        chosen: {
          type: 'object',
          description:
            'On a device’s voice: its choices, each the choice as the device labels it by its name, a number where the label is one (synth2_patch: 6, its patch recalled first as it starts)',
          additionalProperties: true,
        },
      },
      required: ['part', 'to'],
      additionalProperties: false,
    },
  },
  transpose: { type: 'integer', description: `The whole moved by semitones, −${TRANSPOSE_RANGE} to ${TRANSPOSE_RANGE}; drums stay as written` },
  tempo: { type: 'number', description: 'A factor of the score’s own tempo, 0.25 to 4 (1 as written)' },
  swing: { type: 'number', description: 'The off-beat’s place, 0.5 (straight) to 0.75' },
  loop: { type: 'boolean', description: 'It comes round at its end until stopped' },
};

const scoreParts: AgentTool = {
  name: 'score_parts',
  title: 'A score’s parts and the voices for them',
  description:
    'A MIDI score’s parts (each a track’s notes on one channel: its id, label, how many notes, lowest and highest key, whether drums), the voices there are now to perform it on (each device plugged in’s voices: a synth on its channel, drums, a group of pads; cells’ instruments, rendered; this browser’s synth), how the person last performed it in this browser, and the performances kept of it.',
  input: {
    type: 'object',
    properties: { score: { type: 'string', description: 'The score’s page, as library_query names it' } },
    required: ['score'],
    additionalProperties: false,
  },
  readOnly: true,
  run: async (args) => {
    open();
    const page = scoreNamed(String(args.score));
    const parts = scorePartsOf(await scoreFile(page));
    const list = declared();
    const kept = performancesOf(page.name);
    return said(
      `${page.title}: ${parts.length} part${parts.length === 1 ? '' : 's'}, ${offered(list).length} voices here, ${kept.length} kept performance${kept.length === 1 ? '' : 's'}.`,
      {
        parts: parts.map(partShown),
        voices: offered(list).map(targetShown),
        last: performanceShown(lastPerformance(page.name, parts, list)),
        kept: kept.map((k) => ({ name: k.name, title: k.title, ...performanceShown(performanceOf(k.meta)) })),
      },
    );
  },
};

const performScore: AgentTool = {
  name: 'perform_score',
  title: 'Perform a score',
  description:
    'Performs a MIDI score as the app’s one playback, which the person sees in the bar and can stop: from a kept performance (`performance`), or the score as the person last performed it (`score`), each changed by what else is given. Cells’ voices are rendered first, then every voice starts on one clock. Only notes go to a device. It answers once it has begun; stop_playing stops it.',
  input: {
    type: 'object',
    properties: {
      score: { type: 'string', description: 'The score’s page; or give performance' },
      performance: { type: 'string', description: 'A kept performance’s page, as score_parts lists them' },
      ...how,
    },
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    if (!args.score === !args.performance) throw new Error('Give a score or a performance, one of them.');
    const { score, kept } = args.performance ? keptNamed(String(args.performance)) : { score: scoreNamed(String(args.score)), kept: undefined };
    const file = await scoreFile(score);
    const parts = scorePartsOf(file);
    const list = declared();
    const p = asked(args, kept ? performanceOf(kept.meta) : lastPerformance(score.name, parts, list), parts, list);
    const key = kept ? `performance:${kept.name}` : `score:${score.name}`;
    const title = kept?.title ?? score.title;
    await perform(file, p, { key, title, page: (kept ?? score).name });
    const now = playback.now;
    if (!now || now.key !== key) throw new Error('It was stopped before it began.');
    return said(`Performing ${title}${now.through ? ` on ${now.through}` : ''}: ${now.seconds.toFixed(1)} s${p.loop ? ', looping until stopped' : ''}.`, {
      playing: key,
      seconds: now.seconds,
      performance: performanceShown(p),
    });
  },
};

const stopPlaying: AgentTool = {
  name: 'stop_playing',
  title: 'Stop what plays',
  description: 'Stops whatever the app is playing (a performance, a recording, a slot), as the bar’s stop does; every device sent notes is sent All Notes Off.',
  input: { type: 'object', properties: {}, additionalProperties: false },
  run: () => {
    const now = playback.now;
    const was = now?.title ?? (playback.preparing ? 'what was being prepared' : undefined);
    playback.stop();
    return was ? said(`Stopped ${was}.`, { stopped: now?.key ?? playback.preparing }) : said('Nothing was playing.', {});
  },
};

const keepPerformance: AgentTool = {
  name: 'keep_performance',
  title: 'Keep a performance',
  description:
    'Keeps a performance of a score as a page under processors/performances/ (engine perform, its source the score), as one change the person can undo: the score as the person last performed it, changed by what else is given. Its page performs it, and the devices and instruments it plays on show it as related.',
  input: {
    type: 'object',
    properties: {
      score: { type: 'string', description: 'The score’s page' },
      title: { type: 'string', description: 'The performance’s title; “<score>, performed” when none' },
      ...how,
    },
    required: ['score'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    const score = scoreNamed(String(args.score));
    const parts = scorePartsOf(await scoreFile(score));
    const list = declared();
    const p = asked(args, args.voices !== undefined ? plainPerformance() : lastPerformance(score.name, parts, list), parts, list);
    if (!p.voicings.length) throw new Error('No part has a voice: give voices.');
    let at = '';
    const c = await agentChange('The agent is keeping a performance…', () => {
      const made = performancePlan(score, p, typeof args.title === 'string' ? args.title : '');
      at = made.at;
      return made.plan;
    });
    if (!c) throw new Error('Nothing was kept.');
    return said(`${c.what} (change ${c.id}; undo it with undo_change).`, { change: c.id, page: at, performance: performanceShown(p) });
  },
};

export const agentPerform: readonly AgentTool[] = [scoreParts, performScore, stopPlaying, keepPerformance];
