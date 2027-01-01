/**
 * A controller's configurable controls (its MIDI templates, its custom modes): sets of what each of its knobs, faders or
 * pads sends, chosen and edited on the device or by its maker's tool, which the device keeps. A driver that reads them
 * declares how (`TemplateStore`): the slot of its read state they come in, and how its bytes are told as templates. The
 * app shows them on Edit › Controls › Templates for every such driver, names what each control sends in the MIDI log, and keeps a
 * template as a page of its own (a `data` page of format `midi-template`, its controls in its frontmatter in the shape a
 * device page keeps learned controls, the device's own bytes beside it). Pure.
 */
import type { NamedControl } from '../midi/controls';
import type { Link } from './driver';
import { linkedPage, linkTo } from '../format/library';
import type { YamlValue } from '../format/yaml';
import { writePage } from '../format/page';
import { pageHash, slug, type LibraryFile, type Sha256 } from '../format/names';

/** What a control of a template sends: a CC, an NRPN (14 or 7 bits), nothing, or a kind the driver doesn't name. */
export type TemplateKind = 'cc' | 'nrpn' | 'nrpn7' | 'off' | 'other';

export interface TemplateControl {
  /** The control on the device, as its maker labels it: `Knob 1`. */
  readonly control: string;
  readonly kind: TemplateKind;
  /** 1 to 16, or `track` where it sends on the channel of the track or part chosen on the device. */
  readonly channel: number | 'track';
  /** Its CC's or NRPN's number (an NRPN's MSB × 128 + LSB). */
  readonly number?: number;
  /** The values it sends at its two ends: the bottom may be above the top, where it sends in reverse. */
  readonly bottom: number;
  readonly top: number;
  /** It rests at its middle, as a pan does. */
  readonly bipolar?: boolean;
}

export interface ControlTemplate {
  /** From 0, as the device counts its templates. */
  readonly index: number;
  /** As the device names it, empty where it has no name. */
  readonly name: string;
  readonly controls: readonly TemplateControl[];
  /** The device's own bytes of this template alone, as a write would send them back. */
  readonly bytes?: Uint8Array;
}

/** How a driver's templates are read and told. */
export interface TemplateStore {
  /** What the device calls them: `MIDI templates`, `Custom modes`. */
  readonly label: string;
  /** The slot of its read state they arrive in, held as the device's bytes. */
  readonly slot: string;
  /** How many it keeps. */
  readonly count: number;
  /** Its bytes told as templates, each with its own bytes, and what couldn't be read. */
  readonly decode: (bytes: Uint8Array) => { readonly templates: readonly ControlTemplate[]; readonly problems: readonly string[] };
  /** Words for a control's `track` channel: `the track's channel`. */
  readonly trackChannel: string;
  /** The remote control's parts whose channels a `track` channel may be (the tracks a template plays on), by id. */
  readonly trackParts?: readonly string[];
  /** Its controls' labels, in order: every template has these (`Knob 1` … `Knob 8`). */
  readonly controls: readonly string[];
  /** The longest name the device keeps for a template. */
  readonly nameLength?: number;
  /** A template as the device's own bytes, as a write would send it: kept beside its page, so the page and its file agree. */
  readonly encode?: (t: ControlTemplate) => Uint8Array;
  /**
   * A template's own bytes put on the device as its template `n`, counted from 0 (decision 225): every one it holds handed
   * to `keep` first, in `slot`'s bytes, and the new one read back; why not, in words, or null.
   */
  readonly write?: (link: Link, n: number, bytes: Uint8Array, keep: (was: Uint8Array) => Promise<void>) => Promise<string | null>;
  /** Where its reading comes from, and whether it was run on hardware. */
  readonly source: string;
}

const KIND_WORDS: Record<TemplateKind, string> = { cc: 'CC', nrpn: 'NRPN', nrpn7: 'NRPN (7 bits)', off: 'nothing', other: 'another kind' };

/** A template's title: its name, else its number. */
export const templateTitle = (t: Pick<ControlTemplate, 'index' | 'name'>, label = 'Template'): string => t.name.trim() || `${label.replace(/s$/, '')} ${t.index + 1}`;

/** What a control sends, in words: `CC 74`, `NRPN 0:3`, `nothing`. */
export function sendsText(c: TemplateControl): string {
  if (c.kind === 'off' || c.kind === 'other') return KIND_WORDS[c.kind];
  const n = c.number ?? 0;
  return c.kind === 'cc' ? `CC ${n}` : `${KIND_WORDS[c.kind]} ${Math.floor(n / 128)}:${n % 128}`;
}

/** Its range in words: `0–127`, `127–0 (reversed)`, `0–127, centred`. */
export const rangeText = (c: TemplateControl): string => `${c.bottom}–${c.top}${c.bottom > c.top ? ' (reversed)' : ''}${c.bipolar ? ', centred' : ''}`;

/**
 * A template's controls as named controls (decision 027), so the log and the learner name what they send: each control
 * that sends a CC or an NRPN, on its own channel or on each of `tracks` (the channels a track can take), named
 * `<template> · <control>`.
 */
export function templateNamed(t: ControlTemplate, tracks: readonly number[], label = 'Template'): NamedControl[] {
  const title = templateTitle(t, label);
  return t.controls.flatMap((c): NamedControl[] => {
    if ((c.kind !== 'cc' && c.kind !== 'nrpn' && c.kind !== 'nrpn7') || c.number === undefined) return [];
    const kind = c.kind === 'cc' ? 'cc' : 'nrpn';
    return (c.channel === 'track' ? tracks : [c.channel]).map((channel) => ({ name: `${title} · ${c.control}`, channel, kind, number: c.number, source: 'template' }));
  });
}

/** The folder a driver's templates are kept in. */
export const templateFolder = (driver: string): string => `templates/${driver}/`;

/** A control as a template page writes it: the learned controls' shape (`cc: 74`, `nrpn: "0:3"`), with its control and range. */
function controlValue(c: TemplateControl): { [key: string]: YamlValue } {
  const n = c.number ?? 0;
  const sends: { [key: string]: YamlValue } =
    c.kind === 'cc'
      ? { cc: n }
      : c.kind === 'nrpn' || c.kind === 'nrpn7'
        ? { nrpn: `${Math.floor(n / 128)}:${n % 128}`, ...(c.kind === 'nrpn7' ? { bits: 7 } : {}) }
        : { sends: c.kind };
  return { name: c.control, channel: c.channel, ...sends, bottom: c.bottom, top: c.top, ...(c.bipolar ? { bipolar: true } : {}) };
}

/** A template's controls as its page writes them (`controls:`). */
export const templateControlsValue = (controls: readonly TemplateControl[]): YamlValue => controls.map(controlValue);

/** The device a template page is set up to play (`for: [[devices/nts-1]]`), by its page's name. */
export const templateFor = (meta: { readonly [key: string]: YamlValue }): string | undefined => (typeof meta.for === 'string' ? linkedPage(meta.for) : undefined);

/** The driver of the kind of device a template page plays (`plays: nts-1-mk2`), where it names one. */
export const templatePlays = (meta: { readonly [key: string]: YamlValue }): string | undefined => (typeof meta.plays === 'string' && meta.plays ? meta.plays : undefined);

/**
 * A template set up for a device from the controls it is known by (its driver's, the person's): each of the store's
 * controls given the next of its CCs in order, on its channel, over its range (its values' where it names them), the
 * rest sending nothing. `skip` leaves out controls by name (a volume, a program's bank).
 */
export function templateFrom(store: Pick<TemplateStore, 'controls'>, index: number, name: string, known: readonly NamedControl[]): ControlTemplate {
  const ccs = known.filter((c) => c.kind === 'cc' && c.number !== undefined);
  const seen = new Set<string>();
  const picked = ccs.filter((c) => {
    const key = `${c.channel}:${c.number}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    index,
    name,
    controls: store.controls.map((control, i): TemplateControl => {
      const c = picked[i];
      return c
        ? { control, kind: 'cc', channel: c.channel, number: c.number!, bottom: 0, top: c.values?.length ? Math.min(127, c.values.length - 1) : 127 }
        : { control, kind: 'off', channel: 'track', bottom: 0, top: 127 };
    }),
  };
}

/** What a template's control plays on the device it is for: the name that device gives its address, any channel where it follows the track. */
export function playedBy(c: TemplateControl, known: readonly NamedControl[]): NamedControl | undefined {
  if (c.kind === 'off' || c.kind === 'other' || c.number === undefined) return undefined;
  const kind = c.kind === 'cc' ? 'cc' : 'nrpn';
  return known.find((k) => k.kind === kind && k.number === c.number && (c.channel === 'track' || k.channel === c.channel));
}

/** A template kept as a page: a `data` page of format `midi-template` under `templates/<driver>/`, its own bytes beside it. */
export async function templatePageFiles(
  t: ControlTemplate,
  o: {
    readonly title: string;
    readonly driver: string;
    readonly device?: string;
    /** The device it is set up to play, whose names its controls are shown by. */
    readonly for?: string;
    /** The driver of the kind of device it plays, where no device page is named (a driver's own template, brought to any library). */
    readonly plays?: string;
    /** Its page's own name in its folder, in place of one by its title and hash: a driver's template held once. */
    readonly base?: string;
    readonly taken: string;
    readonly sha256: Sha256;
    readonly tags?: readonly string[];
    readonly says: string;
  },
): Promise<{ readonly files: readonly LibraryFile[]; readonly name: string; readonly hash?: string }> {
  const hash = t.bytes ? await pageHash(o.sha256, t.bytes) : undefined;
  const base = o.base ?? `${slug(o.title, 'template')}${hash ? `-${hash.slice(7, 15)}` : ''}`;
  const name = `${templateFolder(o.driver)}${base}`;
  const frontmatter: { [key: string]: YamlValue } = {
    kind: 'data',
    title: o.title,
    tags: [...(o.tags ?? [o.driver])],
    added: o.taken,
    ...(o.device ? { source: linkTo(o.device) } : {}),
    format: 'midi-template',
    driver: o.driver,
    template: t.index + 1,
    ...(o.for ? { for: linkTo(o.for) } : {}),
    ...(o.plays ? { plays: o.plays } : {}),
    controls: templateControlsValue(t.controls),
    ...(t.bytes && hash ? { attachment: `${base}.syx`, hash } : {}),
  };
  return {
    name,
    ...(hash ? { hash } : {}),
    files: [...(t.bytes ? [{ path: `${name}.syx`, data: t.bytes }] : []), { path: `${name}.md`, data: writePage({ frontmatter, body: `${o.says}\n` }) }],
  };
}

/** A template page's controls read back, each checked; what can't be read is left out. */
export function templateOfPage(meta: { readonly [key: string]: YamlValue }): ControlTemplate | undefined {
  if (meta.format !== 'midi-template' || !Array.isArray(meta.controls)) return undefined;
  const controls: TemplateControl[] = [];
  for (const v of meta.controls) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const o = v as { readonly [key: string]: YamlValue };
    const channel = o.channel === 'track' ? 'track' : typeof o.channel === 'number' && Number.isInteger(o.channel) && o.channel >= 1 && o.channel <= 16 ? o.channel : undefined;
    if (typeof o.name !== 'string' || channel === undefined) continue;
    const pair = typeof o.nrpn === 'string' ? /^(\d+):(\d+)$/.exec(o.nrpn) : null;
    const kind: TemplateKind = typeof o.cc === 'number' ? 'cc' : pair ? (o.bits === 7 ? 'nrpn7' : 'nrpn') : o.sends === 'off' ? 'off' : 'other';
    const number = kind === 'cc' ? (o.cc as number) : pair ? Number(pair[1]) * 128 + Number(pair[2]) : undefined;
    const value = (x: YamlValue | undefined, fallback: number) => (typeof x === 'number' && Number.isInteger(x) ? x : fallback);
    controls.push({
      control: o.name,
      kind,
      channel,
      ...(number !== undefined ? { number } : {}),
      bottom: value(o.bottom, 0),
      top: value(o.top, 127),
      ...(o.bipolar === true ? { bipolar: true } : {}),
    });
  }
  const index = typeof meta.template === 'number' && meta.template >= 1 ? meta.template - 1 : 0;
  return { index, name: typeof meta.title === 'string' ? meta.title : '', controls };
}

/** Numbers in words, runs joined: `1–8`, `1, 3–4`. */
export function numbersText(ns: readonly number[]): string {
  const sorted = [...new Set(ns)].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
    runs.push(j > i ? `${sorted[i]}–${sorted[j]}` : `${sorted[i]}`);
    i = j + 1;
  }
  return runs.join(', ');
}

/**
 * Every template's controls as named controls, one name an address: a control only one template sends there named as
 * `templateNamed` names it; one several send (which is chosen on the device is not known here) by its control and the
 * templates that send it, `Knob 8 (MIDI templates 1–8)`.
 */
export function templatesNamed(list: readonly ControlTemplate[], tracks: readonly number[], label = 'Templates'): NamedControl[] {
  const by = new Map<string, { readonly c: NamedControl; readonly controls: Set<string>; readonly templates: number[] }>();
  for (const t of list)
    for (const c of templateNamed(t, tracks, label)) {
      const key = `${c.channel}:${c.kind}:${c.number}`;
      const control = c.name.slice(c.name.lastIndexOf(' · ') + 3);
      const was = by.get(key);
      if (was) {
        was.controls.add(control);
        was.templates.push(t.index + 1);
      } else by.set(key, { c, controls: new Set([control]), templates: [t.index + 1] });
    }
  return [...by.values()].map(({ c, controls, templates }) => (templates.length === 1 ? c : { ...c, name: `${[...controls].join(' / ')} (${label} ${numbersText(templates)})` }));
}

/** Templates that send the same, together: each group's templates and the controls they share. */
export function sameTemplates(list: readonly ControlTemplate[]): { readonly templates: readonly ControlTemplate[]; readonly controls: readonly TemplateControl[] }[] {
  const by = new Map<string, ControlTemplate[]>();
  for (const t of list) {
    const key = JSON.stringify(t.controls);
    by.set(key, [...(by.get(key) ?? []), t]);
  }
  return [...by.values()].map((ts) => ({ templates: ts, controls: ts[0]!.controls }));
}
