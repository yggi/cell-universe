/**
 * Lifted from Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982 (MIT): its `ccRead`, `ccWrite` and `ccDecode`, ported to
 * a `Link` and typed; its notes in docs/NOTAS.md, line 1409.
 *
 * The Circuit Tracks' 8 MIDI templates (its CC presets: what MIDI 1 and 2's eight knobs send), kept in its internal
 * memory, not on the card. Circuit Hacks' reading of the stock firmware 1.2.1, run there on its author's unit; read here,
 * not yet run on the owner's unit. No file session is open around them.
 *
 * - **A read:** `F0 00 20 29 01 64 07 00 40 42 <n> F7`, n 0 to 7, answered by `07 00 10 42 <n> <containers> F7`
 *   (`20` in place of `10`: no such template).
 * - **A write:** `07 00 45 42 <n> <containers> F7`, answered by `15` where it is taken, `25` where not (its `ccWrite`).
 * - **Its containers:** `20 <length> <ASCII>` the name; `49 <knob> 02 00 00 <channel> <flags> 00 <number> <top>
 *   <bottom>` a knob sending a CC; `4C <knob> <type> 00 00 <channel> <flags> 00` then the number, top and bottom in two
 *   7-bit bytes each (the low first) another type; `41 <knob> 00` a knob that sends nothing. A container's length is its
 *   tag's low nibble plus 2. Flags: `40` the track's channel in place of its own, `01` bipolar. Channels count from 0.
 * - **Types:** 2 a CC, 5 an NRPN of 14 bits, `0A` one of 7 bits (Circuit Hacks' editor's names; Components sets any
 *   but a CC back to its default when it reads a template).
 */
import { templatePageFiles, type BroughtPage, type ControlTemplate, type Link, type TemplateControl, type TemplateStore } from '../sdk';

const NOVATION = [0xf0, 0x00, 0x20, 0x29, 0x01, 0x64] as const;
export const TEMPLATES = 8;
export const TEMPLATE_KNOBS = 8;

/** What a knob of a template sends. */
export interface TemplateKnob {
  readonly knob: number;
  /** `cc`, `nrpn14`, `nrpn7`, `off`, or the type's number where it has no name here. */
  readonly type: 'cc' | 'nrpn14' | 'nrpn7' | 'off' | number;
  /** 1 to 16, or `track` where it sends on the track's channel. */
  readonly channel: number | 'track';
  readonly bipolar: boolean;
  /** Its CC's or NRPN's number. */
  readonly number: number;
  readonly bottom: number;
  readonly top: number;
}

/** A template read: its name (empty where it has none) and its eight knobs. */
export interface MidiTemplate {
  readonly index: number;
  readonly name: string;
  readonly knobs: readonly TemplateKnob[];
}

const TYPES: Record<number, TemplateKnob['type']> = { 2: 'cc', 5: 'nrpn14', 0x0a: 'nrpn7' };

/** The request for template `n` (0 to 7). */
export const templateRequest = (n: number): Uint8Array => Uint8Array.of(...NOVATION, 0x07, 0x00, 0x40, 0x42, n, 0xf7);

/** Whether a message answers the request for template `n`: `10` its containers, `20` no such template. */
export const isTemplateReply = (n: number) => (m: Uint8Array) =>
  m.length > 11 && NOVATION.every((b, i) => m[i] === b) && m[6] === 0x07 && m[9] === 0x42 && m[10] === n && (m[8] === 0x10 || m[8] === 0x20);

/** A template's reply read into its name and knobs; a knob it doesn't mention sends nothing. */
export function decodeTemplate(reply: Uint8Array): MidiTemplate | { readonly problem: string } {
  const index = reply[10] ?? 0;
  if (reply[8] !== 0x10) return { problem: `template ${index + 1}: the device has no such template` };
  const d = reply.subarray(11, reply.length - 1);
  let name = '';
  const knobs: TemplateKnob[] = Array.from({ length: TEMPLATE_KNOBS }, (_, knob) => ({ knob, type: 'off', channel: 'track', bipolar: false, number: 0, bottom: 0, top: 0 }));
  for (let i = 0; i < d.length;) {
    const tag = d[i]!;
    if (tag === 0x20) {
      const length = d[i + 1] ?? 0;
      name = String.fromCharCode(...d.subarray(i + 2, i + 2 + Math.min(length, 32))).replace(/[^\x20-\x7e]/g, '');
      i += 2 + length;
      continue;
    }
    if ((tag & 0xf0) !== 0x40) return { problem: `template ${index + 1}: a container ${tag.toString(16)} not known at byte ${11 + i}` };
    const knob = d[i + 1]!;
    const wide = tag === 0x4c;
    if (knob < TEMPLATE_KNOBS && (tag === 0x49 || wide)) {
      const two = (at: number) => d[i + at]! | (d[i + at + 1]! << 7);
      const flags = d[i + 6]!;
      const type = d[i + 2]!;
      knobs[knob] = {
        knob,
        type: wide ? (TYPES[type] ?? type) : 'cc',
        channel: flags & 0x40 ? 'track' : d[i + 5]! + 1,
        bipolar: !!(flags & 1),
        number: wide ? two(8) : d[i + 8]!,
        top: wide ? two(10) : d[i + 9]!,
        bottom: wide ? two(12) : d[i + 10]!,
      };
    }
    i += (tag & 15) + 2;
  }
  return { index, name, knobs };
}

const WIRE: Record<string, number> = { cc: 2, nrpn14: 5, nrpn7: 0x0a };

/** A template as the containers its reply carries (Circuit Hacks' `ccEncode`): what the model answers with. */
export function encodeTemplate(t: Pick<MidiTemplate, 'name' | 'knobs'>): number[] {
  const out: number[] = [];
  if (t.name) out.push(0x20, t.name.length, ...[...t.name].map((c) => c.charCodeAt(0) & 0x7f));
  for (const k of t.knobs) {
    const wire = typeof k.type === 'number' ? k.type : WIRE[k.type];
    if (!wire) {
      out.push(0x41, k.knob, 0);
      continue;
    }
    const flags = (k.channel === 'track' ? 0x40 : 0) | (k.bipolar ? 1 : 0);
    const channel = k.channel === 'track' ? 0 : k.channel - 1;
    if (wire === 2) out.push(0x49, k.knob, 2, 0, 0, channel, flags, 0, k.number & 127, k.top & 127, k.bottom & 127);
    else out.push(0x4c, k.knob, wire, 0, 0, channel, flags, 0, k.number & 127, (k.number >> 7) & 127, k.top & 127, (k.top >> 7) & 127, k.bottom & 127, (k.bottom >> 7) & 127);
  }
  return out;
}

/** A template's reply: `07 00 10 42 <n> <containers>`. */
export const templateReply = (n: number, t: Pick<MidiTemplate, 'name' | 'knobs'>): number[] => [...NOVATION, 0x07, 0x00, 0x10, 0x42, n, ...encodeTemplate(t), 0xf7];

/** The knobs' CCs as the stock firmware's templates start (Circuit Hacks' `CC_DEF`), each on the track's channel, 0 to 127. */
export const DEFAULT_TEMPLATE_CCS = [1, 2, 5, 11, 12, 13, 71, 74] as const;
export const defaultTemplateKnobs = (): TemplateKnob[] =>
  DEFAULT_TEMPLATE_CCS.map((number, knob) => ({ knob, type: 'cc', channel: 'track', bipolar: false, number, bottom: 0, top: 127 }));

/**
 * The eight templates, each its reply as the device sent it (what a write would send back) and read: none further once
 * one is not answered within a second, as where a firmware doesn't know the request.
 */
export async function readTemplates(
  link: Link,
): Promise<{ readonly replies: readonly Uint8Array[]; readonly templates: readonly MidiTemplate[]; readonly problems: readonly string[] }> {
  const replies: Uint8Array[] = [];
  const templates: MidiTemplate[] = [];
  const problems: string[] = [];
  for (let n = 0; n < TEMPLATES; n++) {
    const reply = await link.request(templateRequest(n), isTemplateReply(n), 1000);
    if (!reply) {
      problems.push(`MIDI template ${n + 1}: no answer`);
      break;
    }
    const t = decodeTemplate(reply);
    if ('problem' in t) problems.push(t.problem);
    else {
      replies.push(reply);
      templates.push(t);
    }
  }
  return { replies, templates, problems };
}

/**
 * A template's reply put on the device as template `n`, the eight it holds read and handed to `keep` first, and read back
 * as it stands there; why not, in words, or null.
 */
export async function writeTemplate(link: Link, n: number, reply: Uint8Array, keep: (was: Uint8Array) => Promise<void>): Promise<string | null> {
  if (n < 0 || n >= TEMPLATES) return `it keeps ${TEMPLATES}`;
  const said = decodeTemplate(reply);
  if ('problem' in said) return said.problem;
  const now = await readTemplates(link);
  if (now.replies.length < TEMPLATES) return `what it holds could not be read to be kept (${now.problems.join('; ')})`;
  await keep(joinReplies(now.replies));
  const answers = (m: Uint8Array) => m.length > 10 && NOVATION.every((b, i) => m[i] === b) && m[6] === 0x07 && m[9] === 0x42 && m[10] === n && (m[8] === 0x15 || m[8] === 0x25);
  const m = await link.request(Uint8Array.of(...NOVATION, 0x07, 0x00, 0x45, 0x42, n, ...reply.subarray(11, reply.length - 1), 0xf7), answers, 3000);
  if (m?.[8] !== 0x15) return m ? 'the device refused it' : 'no answer in time';
  const back = await link.request(templateRequest(n), isTemplateReply(n), 3000);
  const stands = back && decodeTemplate(back);
  return stands && !('problem' in stands) && JSON.stringify({ ...stands, index: 0 }) === JSON.stringify({ ...said, index: 0 }) ? null : 'it reads back otherwise';
}

const KINDS: Record<string, TemplateControl['kind']> = { cc: 'cc', nrpn14: 'nrpn', nrpn7: 'nrpn7', off: 'off' };

/** A template read as every driver's are told (`../templates.ts`): its knobs `Knob 1` to `Knob 8`, its own reply its bytes. */
export const controlTemplate = (t: MidiTemplate, bytes?: Uint8Array): ControlTemplate => ({
  index: t.index,
  name: t.name,
  controls: t.knobs.map((k) => ({
    control: `Knob ${k.knob + 1}`,
    kind: KINDS[String(k.type)] ?? 'other',
    channel: k.channel,
    ...(k.type === 'off' ? {} : { number: k.number }),
    bottom: k.bottom,
    top: k.top,
    ...(k.bipolar ? { bipolar: true } : {}),
  })),
  ...(bytes ? { bytes } : {}),
});

const WIRE_KINDS: Record<TemplateControl['kind'], TemplateKnob['type']> = { cc: 'cc', nrpn: 'nrpn14', nrpn7: 'nrpn7', off: 'off', other: 'off' };

/** A template's controls as its knobs, the reverse of `controlTemplate`: a control by its place, a kind it can't send off. */
export const knobsOf = (t: Pick<ControlTemplate, 'controls'>): TemplateKnob[] =>
  defaultTemplateKnobs().map((d, knob) => {
    const c = t.controls[knob];
    if (!c || WIRE_KINDS[c.kind] === 'off') return { ...d, type: 'off', number: 0, bottom: 0, top: 0 };
    return { knob, type: WIRE_KINDS[c.kind], channel: c.channel, bipolar: !!c.bipolar, number: c.number ?? 0, bottom: c.bottom, top: c.top };
  });

/** Replies one after another, as a read keeps them. */
export function joinReplies(replies: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(replies.reduce((n, r) => n + r.length, 0));
  replies.reduce((at, r) => (out.set(r, at), at + r.length), 0);
  return out;
}

/** The replies a read keeps one after another (`heldTemplates`), each `F0 … F7`, parted again. */
export function partReplies(bytes: Uint8Array): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < bytes.length;) {
    const end = bytes.indexOf(0xf7, i);
    if (bytes[i] !== 0xf0 || end < 0) break;
    out.push(bytes.slice(i, end + 1));
    i = end + 1;
  }
  return out;
}

/** Its 8 MIDI templates, as Edit › Controls › Templates shows them and the log names what they send. */
export const CIRCUIT_TRACKS_TEMPLATES: TemplateStore = {
  label: 'MIDI templates',
  slot: 'midi-templates',
  count: TEMPLATES,
  trackChannel: 'the channel of the track chosen',
  // a template is MIDI 1's or MIDI 2's: their knobs send it on their channels
  trackParts: ['midi1', 'midi2'],
  write: writeTemplate,
  controls: Array.from({ length: TEMPLATE_KNOBS }, (_, k) => `Knob ${k + 1}`),
  nameLength: 32,
  encode: (t) => Uint8Array.from(templateReply(t.index, { name: t.name.replace(/[^\x20-\x7e]/g, '').slice(0, 32), knobs: knobsOf(t) })),
  source: 'Circuit Hacks’ reading of firmware 1.2.1 (Ghillermo/CIRCUIT-HACKS-RC @ a8be982), not yet run on the owner’s unit',
  decode: (bytes) => {
    const templates: ControlTemplate[] = [];
    const problems: string[] = [];
    for (const reply of partReplies(bytes)) {
      const t = decodeTemplate(reply);
      if ('problem' in t) problems.push(t.problem);
      else templates.push(controlTemplate(t, reply));
    }
    return { templates, problems };
  },
};

/**
 * A MIDI template for a Korg NTS-1 digital kit mkII on a Circuit Tracks MIDI track, brought by this driver to any library:
 * its eight knobs the NTS-1's most played, each on the track's channel over its whole range, the NTS-1 set to that
 * channel. The CCs are Korg's [read: KORG NTS-1 mkII digital kit MIDI Implementation 1.00 (2024.03.18), 2-1, as the
 * NTS-1's driver lists them, src/core/devices/nts-1/parameters.ts @ 3841e9c]; the choice of knobs is ours: the
 * oscillator's two parameters, the filter, the envelope's two ends and the two effects' mixes, no type switch among them (a type
 * stepped by a knob jumps between sounds).
 */
const NTS_1_KNOBS: readonly (readonly [cc: number, what: string])[] = [
  [54, 'OSC A'],
  [55, 'OSC B'],
  [43, 'CUTOFF'],
  [44, 'RESONANCE'],
  [16, 'ATTACK'],
  [19, 'RELEASE'],
  [33, 'DELAY MIX'],
  [36, 'REVERB MIX'],
];

export const NTS_1_TEMPLATE: ControlTemplate = {
  index: 0,
  name: 'NTS-1',
  controls: NTS_1_KNOBS.map(([number], k) => ({ control: `Knob ${k + 1}`, kind: 'cc', channel: 'track', number, bottom: 0, top: 127 })),
};

/** The NTS-1 template as a page: `templates/circuit-tracks/nts-1`, playing an `nts-1-mk2`, its bytes beside it. */
export const NTS_1_TEMPLATE_PAGE: BroughtPage = {
  name: 'templates/circuit-tracks/nts-1',
  title: 'NTS-1 on a MIDI track',
  about: 'A MIDI template whose eight knobs play a Korg NTS-1 mkII’s oscillator, filter, envelope and effects on the track’s channel.',
  files: async ({ sha256, taken }) => {
    // its own name, not one by its hash, so a library holds it once and a later driver can tell it is there
    const made = await templatePageFiles(
      { ...NTS_1_TEMPLATE, bytes: Uint8Array.from(templateReply(NTS_1_TEMPLATE.index, { name: NTS_1_TEMPLATE.name, knobs: knobsOf(NTS_1_TEMPLATE) })) },
      {
        title: NTS_1_TEMPLATE_PAGE.title,
        driver: 'circuit-tracks',
        plays: 'nts-1-mk2',
        base: 'nts-1',
        taken,
        sha256,
        tags: ['circuit-tracks', 'nts-1'],
        says: `Brought by the Circuit Tracks' driver: set the NTS-1's MIDI channel to the MIDI track's, then its knobs play ${NTS_1_KNOBS.map(([, w]) => w).join(', ')}.`,
      },
    );
    return made.files;
  },
};
