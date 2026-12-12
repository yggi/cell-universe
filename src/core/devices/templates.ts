/**
 * A controller's configurable controls (its MIDI templates, its custom modes): sets of what each of its knobs, faders or
 * pads sends, chosen and edited on the device or by its maker's tool, which the device keeps. A driver that reads them
 * declares how (`TemplateStore`): the slot of its read state they come in, and how its bytes are told as templates. The
 * app shows them on Edit › MIDI › Templates for every such driver, names what each control sends in the MIDI log, and keeps a
 * template as a page of its own (a `data` page of format `midi-template`, its controls in its frontmatter in the shape a
 * device page keeps learned controls, the device's own bytes beside it). Pure.
 */
import type { NamedControl } from '../midi/controls';
import { linkTo } from '../format/library';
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

/** A template kept as a page: a `data` page of format `midi-template` under `templates/<driver>/`, its own bytes beside it. */
export async function templatePageFiles(
  t: ControlTemplate,
  o: {
    readonly title: string;
    readonly driver: string;
    readonly device?: string;
    readonly taken: string;
    readonly sha256: Sha256;
    readonly tags?: readonly string[];
    readonly says: string;
  },
): Promise<{ readonly files: readonly LibraryFile[]; readonly name: string; readonly hash?: string }> {
  const hash = t.bytes ? await pageHash(o.sha256, t.bytes) : undefined;
  const base = `${slug(o.title, 'template')}${hash ? `-${hash.slice(7, 15)}` : ''}`;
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
    controls: t.controls.map(controlValue),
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
