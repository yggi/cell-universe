/**
 * A microcell device's face from its manifest (decision 171): the face its own screen draws, kept under the manifest's
 * `layouts.face` in this app's DeviceFace shape (`device-face.ts`), its controls bound by NRPN on the configuration
 * port. Read as the vendor's document is: every field checked, nothing trusted to stand. Its panels go to the channel the
 * device's part is given (the firmware writes channel 1, its configuration port's), and a node this app has no control
 * for (fifth's `steps` and `tracks`, drawn from its sequencer's state, not from a control) becomes a label that says
 * where it is. Pure.
 */
import type { Binding, ControlType, Panel, PanelNode } from '@yggi/webmidi/panels';
import { faceProblems, type DeviceFace, type FaceCell, type FaceChoice, type FaceLook } from '../sdk';
import type { Manifest } from './manifest';

/** The face, or why there is none; `notes` says what was changed to draw it here. */
export interface ManifestFace {
  readonly face: DeviceFace | null;
  readonly problems: readonly string[];
  readonly notes: readonly string[];
}

type Json = unknown;
const isObject = (v: Json): v is Record<string, Json> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isString = (v: Json): v is string => typeof v === 'string';
const COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
// webmidi's control types (its `CONTROL_TYPES`, v0.18.0): a node of another type is the device's own
const controlTypes: readonly string[] = ['button', 'switch', 'knob', 'fader', 'xy', 'label', 'keyboard', 'pads'] satisfies readonly ControlType[];

function choiceOf(v: Json): FaceChoice | null {
  if (!isObject(v) || !isString(v.id) || !isString(v.label)) return null;
  return { id: v.id, label: v.label, ...(isString(v.tint) && COLOUR.test(v.tint) ? { tint: v.tint } : {}) };
}

function cellOf(v: Json): FaceCell | null {
  if (!isObject(v)) return null;
  if (v.kind === 'screen') return { kind: 'screen' };
  if (v.kind === 'part' && isString(v.part)) return { kind: 'part', part: v.part };
  if (v.kind === 'keys' && Array.isArray(v.keys) && typeof v.columns === 'number') {
    const keys = v.keys.map((k) =>
      isObject(k) && isString(k.choice) ? { choice: k.choice } : isObject(k) && isString(k.label) ? { label: k.label, ...(isString(k.legend) ? { legend: k.legend } : {}) } : null,
    );
    if (keys.some((k) => !k)) return null;
    return { kind: 'keys', keys: keys as Exclude<(typeof keys)[number], null>[], columns: Math.max(1, Math.round(v.columns)), ...(v.tall === true ? { tall: true } : {}) };
  }
  return null;
}

function lookOf(v: Json): FaceLook | null {
  if (!isObject(v)) return null;
  const colour = (k: string) => (isString(v[k]) && COLOUR.test(v[k] as string) ? (v[k] as string) : null);
  const face = colour('face'),
    key = colour('key'),
    ink = colour('ink'),
    line = colour('line');
  if (!face || !key || !ink || !line) return null;
  const accent = colour('accent');
  return { face, key, ink, line, ...(accent ? { accent } : {}) };
}

/** A binding on the given channel: an NRPN of the configuration port, as the firmware binds every control. */
function bindingOf(v: Json, channel: number): Binding | null {
  if (!isObject(v) || v.kind !== 'nrpn' || typeof v.number !== 'number') return null;
  const range = Array.isArray(v.range) && v.range.length === 2 && v.range.every((n) => typeof n === 'number') ? (v.range as [number, number]) : undefined;
  return {
    kind: 'nrpn',
    number: v.number,
    channel,
    ...(range ? { range } : {}),
    ...(v.axis === 'x' || v.axis === 'y' ? { axis: v.axis } : {}),
  };
}

function nodeOf(v: Json, channel: number, notes: Set<string>): PanelNode | null {
  if (!isObject(v)) return null;
  if (isString(v.group)) {
    const children = Array.isArray(v.children) ? v.children.map((c) => nodeOf(c, channel, notes)).filter((c): c is PanelNode => !!c) : [];
    return {
      group: v.group,
      ...(isString(v.label) ? { label: v.label } : {}),
      ...(typeof v.columns === 'number' ? { columns: v.columns } : {}),
      ...(v.tabs === true ? { tabs: true } : {}),
      children,
    };
  }
  if (!isString(v.type)) return null;
  const label = isString(v.label) ? v.label : isString(v.id) ? v.id : '';
  const id = isString(v.id) ? { id: v.id } : {};
  if (!controlTypes.includes(v.type)) {
    // a node of the device's own (fifth's steps and tracks): drawn from its state, no control of ours
    notes.add(`${v.type} (${label}): drawn on its own screen from what it plays, here a label`);
    return { type: 'label', ...id, label: `${label}: on its screen` };
  }
  const bind = Array.isArray(v.bind) ? v.bind.map((b) => bindingOf(b, channel)) : [];
  if (bind.some((b) => !b)) notes.add(`${label}: a binding other than an NRPN, left out`);
  return {
    type: v.type as ControlType,
    ...id,
    label,
    bind: bind.filter((b): b is Binding => !!b),
    ...(typeof v.size === 'number' ? { size: v.size } : {}),
    ...(Array.isArray(v.notes) && v.notes.every((n) => typeof n === 'number') ? { notes: v.notes as number[] } : {}),
    ...(typeof v.low === 'number' ? { low: v.low } : {}),
    ...(typeof v.high === 'number' ? { high: v.high } : {}),
    ...(typeof v.columns === 'number' ? { columns: v.columns } : {}),
  } as PanelNode;
}

function panelOf(name: string, v: Json, channel: number, notes: Set<string>): Panel | null {
  if (!isObject(v) || !Array.isArray(v.children)) return null;
  return {
    id: isString(v.id) ? v.id : name,
    name: isString(v.name) ? v.name : name,
    channel,
    ...(typeof v.columns === 'number' ? { columns: v.columns } : {}),
    children: v.children.map((c) => nodeOf(c, channel, notes)).filter((c): c is PanelNode => !!c),
  };
}

/** The face a manifest carries, its panels on `channel` (the device's part on its configuration port). */
export function manifestFace(m: Manifest, channel = 1): ManifestFace {
  const v = m.layouts?.face;
  if (v === undefined) return { face: null, problems: ['its manifest carries no face'], notes: [] };
  if (!isObject(v)) return { face: null, problems: ['its face is not an object'], notes: [] };
  const problems: string[] = [];
  const notes = new Set<string>();
  const choices = Array.isArray(v.choices) ? v.choices.map(choiceOf) : null;
  if (!choices || choices.some((c) => !c)) problems.push('its choices are not each an id and a label');
  const columns = Array.isArray(v.columns) && v.columns.every((c) => c === 'auto' || (typeof c === 'number' && c > 0)) ? (v.columns as (number | 'auto')[]) : null;
  if (!columns) problems.push('its columns are not each a share or auto');
  const areas = Array.isArray(v.areas) && v.areas.every(isString) ? (v.areas as string[]) : null;
  if (!areas) problems.push('its areas are not rows of names');
  const cells: Record<string, FaceCell> = {};
  if (isObject(v.cells))
    for (const [k, c] of Object.entries(v.cells)) {
      const cell = cellOf(c);
      if (cell) cells[k] = cell;
      else problems.push(`its cell ${k} is not keys, a part or the screen`);
    }
  else problems.push('it has no cells');
  const parts: Record<string, Panel> = {};
  if (isObject(v.parts))
    for (const [k, p] of Object.entries(v.parts)) {
      const panel = panelOf(k, p, channel, notes);
      if (panel) parts[k] = panel;
      else problems.push(`its part ${k} is not a panel`);
    }
  else problems.push('it has no parts');
  const look = lookOf(v.look);
  if (!look) problems.push('its look is not four colours');
  if (!isString(v.chosen)) problems.push('it makes no first choice');
  if (problems.length) return { face: null, problems, notes: [...notes] };
  const face: DeviceFace = { choices: choices as FaceChoice[], chosen: v.chosen as string, columns: columns!, areas: areas!, cells, parts, look: look! };
  const standing = faceProblems(face);
  return standing.length ? { face: null, problems: standing, notes: [...notes] } : { face, problems: [], notes: [...notes] };
}
