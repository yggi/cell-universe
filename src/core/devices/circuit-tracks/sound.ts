/**
 * The Circuit Tracks' sound as parameters of its state (decision 074, cell-universe#62): each synth's patch fields a CC
 * or an NRPN reaches while it plays (the patch editor's, `editor.ts`, every one from Novation's Circuit Tracks
 * Programmer's Reference Guide v3 pp. 3–8), each drum's (p. 11), each synth's patch chosen by program change (p. 10),
 * which recalls the patch saved in that slot and so sets every field on its synth's channel at once; and the project's
 * (p. 12) on channel 16, its project chosen there by program change (p. 10), which replaces the whole project playing
 * (decision 153). Read, not run here.
 *
 * The LFOs' flags and fade modes share two NRPNs (0:122 and 0:123), each a band of values there (decision 153): one
 * parameter a flag, its off and on the band's two values. Left out: the fields no message reaches (they go only with
 * the whole patch, by SysEx, which the state doesn't carry).
 */
import type { DeviceParameter, Parameter, ParameterDomain } from '../sdk';
import { LIVE_ONLY, PATCH_FIELDS } from './editor';
import { DRUM_SECTIONS, PROJECT_SECTIONS } from './parameters';

const GUIDE = "Novation's Circuit Tracks Programmer's Reference Guide v3";

const domainOf = (p: Pick<Parameter, 'lo' | 'hi' | 'values'>): ParameterDomain =>
  p.values?.length ? { kind: 'choice', choices: p.values.map((label, i) => ({ from: p.lo + i, label })) } : { kind: 'range', lo: p.lo, hi: p.hi };

const addressOf = (part: string, live: Parameter): DeviceParameter['address'] =>
  live.nrpn ? { kind: 'nrpn', part, msb: live.nrpn[0], lsb: live.nrpn[1] } : { kind: 'cc', part, number: live.cc! };

const OFF_ON = ['off', 'on'];

/** A macro knob's position, by its field's id: `macro3.position`. */
const MACRO = /^macro(\d)\.position$/;

/**
 * A parameter on an NRPN shared by a band of its values (decision 153): an LFO's flag (off and on, two values) or its fade
 * mode (four), its own values from 0 and its band where the guide puts it.
 */
const banded = (part: string, label: string, section: { readonly id: string; readonly label: string }, p: Parameter): DeviceParameter => ({
  id: `${part}.${section.id}.${p.name}`,
  name: `${label} ${section.label} ${p.name}`,
  aspect: 'sound',
  domain: domainOf({ lo: 0, hi: p.hi - p.lo, values: p.values ?? OFF_ON }),
  address: { kind: 'nrpn', part, msb: p.nrpn![0], lsb: p.nrpn![1], band: [p.lo, p.hi] },
  seen: `${GUIDE}, p. 6: NRPN ${p.nrpn![0]}:${p.nrpn![1]}, values ${p.lo}–${p.hi}`,
});

const PATCH_LOSES = 'Loading a patch replaces the one the synth is playing: changes to it not saved on the Circuit Tracks are lost.';
const PROJECT_LOSES = 'Loading a project replaces the whole project playing, its sequences, its mix and both synths’ patches: anything not saved on the Circuit Tracks is lost.';

const SYNTHS = [
  { part: 'synth1', label: 'Synth 1' },
  { part: 'synth2', label: 'Synth 2' },
] as const;

/** A synth's field as a parameter: `synth1.<field id>`, so a patch's bytes and the state name it alike. */
export const synthParameterId = (part: string, field: string): string => `${part}.${field}`;

export const CIRCUIT_TRACKS_SOUND_PARAMETERS: readonly DeviceParameter[] = [
  ...SYNTHS.flatMap(({ part, label }): DeviceParameter[] => [
    {
      id: `${part}.patch`,
      name: `${label} patch`,
      aspect: 'sound',
      domain: { kind: 'choice', choices: Array.from({ length: 64 }, (_, i) => ({ from: i, label: String(i + 1) })) },
      address: { kind: 'program', part },
      recalls: true,
      loses: { says: PATCH_LOSES },
      seen: `${GUIDE}, p. 10: programs 0–63 on a synth's channel load its patches 1–64`,
    },
    ...PATCH_FIELDS.filter((f) => f.live && !f.live.toggle && (f.live.cc !== undefined || f.live.nrpn)).map((f): DeviceParameter => ({
      id: synthParameterId(part, f.id),
      // (its eight macro knobs, CC 80–87, what it is played by: decision 181)
      ...(MACRO.test(f.id) ? { name: `${label} Macro ${MACRO.exec(f.id)![1]}`, played: true } : { name: `${label} ${f.label}` }),
      aspect: 'sound',
      domain: domainOf({ lo: f.lo, hi: f.hi, ...(f.values ? { values: f.values } : {}) }),
      address: addressOf(part, f.live!),
      seen: `${GUIDE}, pp. 3–8: ${f.live!.nrpn ? `NRPN ${f.live!.nrpn[0]}:${f.live!.nrpn[1]}` : `CC ${f.live!.cc}`}`,
    })),
    ...LIVE_ONLY.flatMap((s) => s.parameters.map((p) => banded(part, label, s, p))),
  ]),
  ...DRUM_SECTIONS.flatMap((s) =>
    s.parameters.map((p): DeviceParameter => ({
      id: `drums.${s.id}.${p.name.toLowerCase()}`,
      name: `${s.label} ${p.name}`,
      aspect: 'sound',
      domain: domainOf(p),
      address: addressOf('drums', p),
      seen: `${GUIDE}, p. 11: CC ${p.cc}`,
    })),
  ),
  {
    id: 'project',
    name: 'Project',
    aspect: 'sound',
    domain: { kind: 'choice', choices: Array.from({ length: 64 }, (_, i) => ({ from: i, label: String(i + 1) })) },
    address: { kind: 'program', part: 'project' },
    recalls: true,
    // a project holds both synths' patches and the drums' settings too
    reaches: ['synth1', 'synth2', 'drums'],
    loses: { says: PROJECT_LOSES, impact: 'destructive' },
    seen: `${GUIDE}, p. 10: programs 0–63 on channel 16 load projects 1–64`,
  },
  ...PROJECT_SECTIONS.flatMap((s) =>
    s.parameters.map((p): DeviceParameter => ({
      id: `project.${s.id}.${p.name}`,
      name: `${s.label} ${p.name}`,
      aspect: 'sound',
      domain: p.toggle ? domainOf({ lo: p.lo, hi: p.hi, values: OFF_ON }) : domainOf(p),
      address: addressOf('project', p),
      seen: `${GUIDE}, p. 12: ${p.nrpn ? `NRPN ${p.nrpn[0]}:${p.nrpn[1]}` : `CC ${p.cc}`} on channel 16`,
    })),
  ),
];

/** What a synth's patch (its 340 bytes) says of its parameters: each field a message reaches, by its parameter's id. */
export function synthValues(part: string, body: Uint8Array): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of PATCH_FIELDS)
    if (f.live && !f.live.toggle && (f.live.cc !== undefined || f.live.nrpn)) out[synthParameterId(part, f.id)] = Math.min(f.hi, Math.max(f.lo, body[f.at] ?? f.default));
  return out;
}
