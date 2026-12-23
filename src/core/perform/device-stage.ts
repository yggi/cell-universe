/**
 * A device's stage as the stage's graph takes it (decision 196): what its driver declares, with what is known of it now
 * (its parameters' values, its parts' channels) and what the setup has between its jacks (a part played outside it).
 * Pure: the driver, the values and the wires come in, a play's shape goes out.
 */
import { groupHex } from '@yggi/cell-ui/dsp';
import { channelsFor, type Driver } from '../devices/driver';
import { anchorsOf } from '../devices/jacks';
import type { StageEffect, StagePart, StageProgram, StageSend, StageStrip, StageVoice } from '../devices/stage';
import { valueWords } from '../devices/state';
import { isHost } from '../format/library';
import type { Wire } from '../setups/setup';
import type { GraphPart, GraphStage, GraphVoice, StageGraphIn } from './stage-graph';

/** What is known of the device and of the setup it stands in. */
export interface DeviceStageKnows {
  /** Its page, as the setup's wires name it. */
  readonly id: string;
  /** A parameter's value as its state knows it; undefined where nothing told it. */
  readonly value: (parameter: string) => number | undefined;
  /** The channels its page sets for its parts, by part id. */
  readonly channels?: Readonly<Record<string, unknown>>;
  readonly wires: readonly Wire[];
  /** What a part's processor is, where its own piece says more than the choice of it, by part. */
  readonly processors?: Readonly<Record<string, { readonly title?: string; readonly sub?: string }>>;
  /** What a part's own instrument holds now, where its driver reads it (a group's pads), by part. */
  readonly voices?: Readonly<Record<string, { readonly title?: string; readonly sub?: string }>>;
  /** What stands in a place of its main chain now, where that changes (a pedal's patch), by the effect's id; `none` where nothing does. */
  readonly effects?: Readonly<Record<string, { readonly title: string; readonly sub?: string } | 'none'>>;
  /** What the device keeps in program slots of its own, by the parameter that chooses them: names no driver knows. */
  readonly programs?: Readonly<Record<string, Readonly<Record<number, string>>>>;
  /** The controllers the setup's live parts play into it (decision 202), each on its channel; none named, on any. */
  readonly controllers?: readonly { readonly from: string; readonly channel?: number | readonly number[] }[];
  /** What the device at a wire's end is called. */
  readonly title: (end: string) => string;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Which program a parameter's value chooses, and its name; `assumed` where only what it ships with is known. */
function programNow(d: Driver, p: StageProgram, k: DeviceStageKnows): { readonly program: number; readonly name: string; readonly assumed: boolean } | undefined {
  const parameter = d.parameters?.find((x) => x.id === p.parameter);
  const known = k.value(p.parameter);
  const value = known ?? parameter?.initial;
  if (!parameter || value === undefined) return undefined;
  const assumed = known === undefined;
  if (p.last !== undefined && parameter.domain.kind === 'range') {
    const program = Math.round((value / parameter.domain.hi) * p.last);
    return { program, name: p.names?.[program] ?? k.programs?.[p.parameter]?.[program] ?? `slot ${program}`, assumed };
  }
  const label = parameter.domain.kind === 'choice' ? [...parameter.domain.choices].reverse().find((c) => c.from <= value)?.label : undefined;
  return { program: value, name: label ?? String(value), assumed };
}

/** Where a parameter stands in its range, 0 to 1; undefined where it isn't known. */
function shareOf(d: Driver, parameter: string | undefined, k: DeviceStageKnows): number | undefined {
  const domain = d.parameters?.find((p) => p.id === parameter)?.domain;
  const value = parameter === undefined ? undefined : k.value(parameter);
  return value === undefined || domain?.kind !== 'range' ? undefined : (value - domain.lo) / (domain.hi - domain.lo || 1);
}

/**
 * What a row says of a part's strips, from the parameter each has for it: how far up it stands where there is one, each
 * in percent where there are several (`–` one not known), else why not: nothing told it yet, or no parameter does.
 */
function amountOf(d: Driver, parameters: readonly (string | undefined)[], k: DeviceStageKnows): { readonly level: number } | { readonly note: string } {
  const shares = parameters.map((p) => shareOf(d, p, k));
  if (shares.every((x) => x === undefined)) return { note: parameters.some((p) => p !== undefined) ? 'not read' : 'not told' };
  if (shares.length === 1) return { level: shares[0]! };
  return { note: shares.map((x) => (x === undefined ? '–' : Math.round(x * 100))).join(' · ') };
}

/** Whether a switch is known to be on. */
function isOn(d: Driver, parameter: string | undefined, k: DeviceStageKnows): boolean {
  const domain = d.parameters?.find((p) => p.id === parameter)?.domain;
  return domain?.kind === 'switch' && (k.value(parameter!) ?? 0) >= domain.on;
}

/** The processor a part's notes pass now, as a stage of its events; none where it is off, or nothing told it and it ships so. */
function processorOf(d: Driver, p: StagePart, k: DeviceStageKnows): GraphStage[] {
  const parameter = d.parameters?.find((x) => x.id === p.processor?.parameter);
  const value = parameter && (k.value(parameter.id) ?? parameter.initial);
  if (!parameter || value === undefined || value === p.processor!.none) return [];
  return [{ name: parameter.id, title: k.processors?.[p.id]?.title ?? valueWords(parameter, value), sub: k.processors?.[p.id]?.sub ?? 'before its instrument' }];
}

/** A part's strips as one row of the mixer: their level, or a word on it. */
function stripOf(d: Driver, strips: readonly StageStrip[], k: DeviceStageKnows): NonNullable<GraphPart['strip']> {
  if (strips.every((s) => isOn(d, s.mute, k)) && strips.length) return { plain: true, note: 'muted' };
  const said = strips.length === 1 ? strips[0]!.said : undefined;
  const amount = amountOf(
    d,
    strips.map((s) => s.level),
    k,
  );
  if ('level' in amount) return { plain: true, ...amount };
  const known = !amount.note.startsWith('not');
  return { plain: true, note: said ?? (known ? amount.note : `${strips.length > 1 ? `${strips.length} levels` : 'level'} ${amount.note}`) };
}

/**
 * What stands between a jack out and a jack back in: the device whose sound comes back there, else the one the notes
 * reach, a line on what the setup doesn't say; nothing known, a word on that.
 */
function outsideVoice(d: Driver, v: { readonly out: string; readonly back: string; readonly channel: number }, k: DeviceStageKnows): GraphVoice {
  const anchors = anchorsOf(d.jacks ?? []);
  const nameOf = (key: string) => anchors.find((a) => a.key === key);
  const out = nameOf(v.out)?.jack.label ?? v.out;
  const stream = nameOf(v.back)?.stream;
  const back = `input ${stream?.names?.[v.channel - 1] ?? v.channel}`;
  // (a wire that doesn't say its channels takes them all)
  const backs = k.wires.filter((w) => w.to === k.id && w.signal === 'audio' && w.in === v.back && (!w.channels?.in.length || w.channels.in.includes(v.channel)));
  const outs = k.wires.filter((w) => w.from === k.id && w.signal === 'midi' && w.out === v.out);
  const from = backs[0]?.from;
  const to = outs[0]?.to;
  const page = (end: string) => (isHost(end) ? {} : { page: end });
  if (from !== undefined) return { title: k.title(from), sub: outs.some((w) => w.to === from) ? `${out}, back on ${back}` : `on ${back}`, heard: true, ...page(from) };
  if (to !== undefined) return { title: k.title(to), sub: `${out}, none on ${back}`, heard: true, ...page(to) };
  return { title: 'Nothing patched', sub: `${out}, back on ${back}`, heard: true };
}

/** What comes into a jack: the jack, and what the setup has plugged in there. */
function inputOf(d: Driver, plays: Extract<StageVoice, { readonly kind: 'input' }>, k: DeviceStageKnows): Extract<GraphPart['from'], { readonly kind: 'live' | 'audio' }> {
  const instead = isOn(d, plays.instead?.parameter, k) ? plays.instead : undefined;
  const stream = instead?.stream ?? plays.stream;
  const title = instead?.label ?? anchorsOf(d.jacks ?? []).find((a) => a.key === stream)?.jack.label ?? stream;
  const from = [...new Set(k.wires.filter((w) => w.to === k.id && w.signal === 'audio' && w.in === stream).map((w) => w.from))];
  return {
    kind: 'audio',
    title,
    sub: from.length ? `from ${from.map(k.title).join(', ')}` : 'nothing patched',
    ...(from.length === 1 && !isHost(from[0]!) ? { page: from[0]! } : {}),
  };
}

/** What a stage of its sound is now, by the parameter that chooses it; what its driver says of it where that isn't known. */
function typeOf(d: Driver, e: StageEffect, k: DeviceStageKnows): { readonly sub?: string } {
  const parameter = d.parameters?.find((p) => p.id === e.type);
  const value = parameter && k.value(parameter.id);
  return value !== undefined ? { sub: valueWords(parameter!, value) } : e.sub ? { sub: e.sub } : parameter ? { sub: 'not read' } : {};
}

/** What a send of it says: the jacks it leaves by, else what it is now, else that it is shared. */
function sendSays(d: Driver, e: StageSend, k: DeviceStageKnows): string {
  if (e.to) return `out · ${e.to.map((key) => jackOf(d, key)).join(', ')}`;
  return typeOf(d, e, k).sub ?? 'shared · how much of each';
}
const jackOf = (d: Driver, key: string) => d.jacks?.find((j) => key.startsWith(`${j.id}.`))?.label ?? key;

/** A device's stage now, as the graph takes it; undefined where its driver declares none, or a setup fills it (`liveStageOf`). */
export function deviceStageOf(d: Driver, k: DeviceStageKnows): StageGraphIn | undefined {
  const s = d.stage;
  if (!s || s.filled) return undefined;
  const channels = channelsFor(d, k.channels);
  const parts = s.parts.flatMap((p, i): GraphPart[] => {
    if (p.plays.kind === 'input')
      return [
        {
          id: p.id,
          label: p.label,
          colour: groupHex(i),
          from: inputOf(d, p.plays, k),
          events: [],
          voices: [],
          audio: [],
          ...(p.strips.length ? { strip: stripOf(d, p.strips, k) } : {}),
        },
      ];
    const channel = typeof p.channel === 'object' ? channels[p.channel.part] : p.channel;
    let voice: GraphVoice;
    if (p.plays.kind === 'outside') voice = outsideVoice(d, p.plays, k);
    else {
      const now = p.plays.program && programNow(d, p.plays.program, k);
      if (now && now.program === p.plays.program?.none) return [];
      // (named by its programs where they have names, else the part's own name and which program it is on)
      const named = !!p.plays.program?.names;
      voice = {
        title: named && now ? now.name : p.plays.label,
        sub: [named ? undefined : now ? `${p.plays.sub ?? 'program'} ${now.name}` : p.plays.sub, named && now?.assumed ? 'as it ships' : named ? p.plays.sub : undefined]
          .filter(Boolean)
          .join(' · '),
        heard: true,
        ...k.voices?.[p.id],
      };
    }
    return [
      {
        id: p.id,
        label: p.label,
        colour: groupHex(i),
        from: { kind: 'score', ...(p.note ? { note: p.note } : p.label === `Channel ${channel}` ? {} : { note: `ch ${channel}` }) },
        inputs: (k.controllers ?? [])
          .filter((c) => !c.channel || (typeof c.channel === 'number' ? c.channel === channel : channel !== undefined && c.channel.includes(channel)))
          .filter((c, i, all) => all.findIndex((x) => x.from === c.from) === i)
          .map((c) => ({
            id: c.from,
            title: isHost(c.from) ? 'This computer’s keys' : k.title(c.from),
            sub: 'through this computer',
            ...(isHost(c.from) ? {} : { page: c.from }),
          })),
        events: processorOf(d, p, k),
        voices: [voice],
        audio: [],
        strip: stripOf(d, p.strips, k),
      },
    ];
  });
  const reached = new Set(s.parts.filter((p) => parts.some((x) => x.id === p.id)).flatMap((p) => p.from));
  const to = s.to.map((key) => jackOf(d, key));
  return {
    sources: s.sources.filter((x) => reached.has(x.id)).map((x) => ({ title: x.label, ...(x.sub ? { sub: x.sub } : {}) })),
    split: { title: s.split?.title ?? 'Channels', sub: `${s.split?.by ?? 'by channel'} · into ${parts.filter((p) => p.from.kind === 'score').length}` },
    every: [],
    parts,
    mixed: true,
    ...(s.join ? { join: s.join.title } : {}),
    ...(s.parts.length === 1 && !s.parts[0]!.strips.length ? { straight: true } : {}),
    sends: (s.sends ?? []).map((e) => ({
      name: e.id,
      title: e.label,
      sub: sendSays(d, e, k),
      ...(e.returns ? { back: true } : {}),
      // (a bus with a jack of its own a card: how much of each is at its face)
      ...(e.to
        ? {}
        : {
            rows: parts.map((p) => ({
              label: p.label,
              colour: p.colour,
              part: p.id,
              plain: true,
              ...amountOf(
                d,
                s.parts.find((x) => x.id === p.id)!.strips.map((t) => t.sends?.[e.id]),
                k,
              ),
            })),
          }),
    })),
    main: s.main.flatMap((e) => {
      const now = k.effects?.[e.id];
      return now === 'none' ? [] : [now ? { name: e.id, ...now } : { name: e.id, title: e.label, ...typeOf(d, e, k) }];
    }),
    output: capital(to.join(', ')),
  };
}
