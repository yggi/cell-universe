/**
 * The Circuit Tracks' sound as parameters of its state (decision 074, cell-universe#62): each synth's patch fields a CC
 * or an NRPN reaches while it plays (the patch editor's, `editor.ts`, every one from Novation's Circuit Tracks
 * Programmer's Reference Guide v3 pp. 3–8), each drum's (p. 11), and each synth's patch chosen by program change (p. 10),
 * which recalls the patch saved in that slot and so sets every field on its synth's channel at once. Read, not run here.
 *
 * Left out: a field that shares its NRPN with others (the LFOs' flags), which is set and heard only with them; the
 * fields no message reaches (they go only with the whole patch, by SysEx, which the state doesn't carry); the project's
 * parameters on channel 16, which no part declares; and choosing a project, which replaces more than values (decision 073).
 */
import type { DeviceParameter, ParameterDomain } from '../state';
import type { Parameter } from '../parameter-panel';
import { PATCH_FIELDS } from './editor';
import { DRUM_SECTIONS } from './parameters';

const GUIDE = "Novation's Circuit Tracks Programmer's Reference Guide v3";

const domainOf = (p: Pick<Parameter, 'lo' | 'hi' | 'values'>): ParameterDomain =>
  p.values?.length ? { kind: 'choice', choices: p.values.map((label, i) => ({ from: p.lo + i, label })) } : { kind: 'range', lo: p.lo, hi: p.hi };

const addressOf = (part: string, live: Parameter): DeviceParameter['address'] =>
  live.nrpn ? { kind: 'nrpn', part, msb: live.nrpn[0], lsb: live.nrpn[1] } : { kind: 'cc', part, number: live.cc! };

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
      seen: `${GUIDE}, p. 10: programs 0–63 on a synth's channel load its patches 1–64`,
    },
    ...PATCH_FIELDS.filter((f) => f.live && !f.live.toggle && (f.live.cc !== undefined || f.live.nrpn)).map((f): DeviceParameter => ({
      id: synthParameterId(part, f.id),
      name: `${label} ${f.label}`,
      aspect: 'sound',
      domain: domainOf({ lo: f.lo, hi: f.hi, ...(f.values ? { values: f.values } : {}) }),
      address: addressOf(part, f.live!),
      seen: `${GUIDE}, pp. 3–8: ${f.live!.nrpn ? `NRPN ${f.live!.nrpn[0]}:${f.live!.nrpn[1]}` : `CC ${f.live!.cc}`}`,
    })),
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
];

/** What a synth's patch (its 340 bytes) says of its parameters: each field a message reaches, by its parameter's id. */
export function synthValues(part: string, body: Uint8Array): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of PATCH_FIELDS)
    if (f.live && !f.live.toggle && (f.live.cc !== undefined || f.live.nrpn)) out[synthParameterId(part, f.id)] = Math.min(f.hi, Math.max(f.lo, body[f.at] ?? f.default));
  return out;
}
