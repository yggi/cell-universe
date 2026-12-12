/**
 * The NTS-1 digital kit mkII's remote control (decision 020, cell-universe#107): its keys and every CC Korg documents, a
 * tab per engine, on the one channel set on the unit; each CC sets the program playing, which the unit forgets unless
 * its program is written on it (decision 073: a parameter). Nothing else is sent: no NRPN, no program change, and no
 * SysEx but its current program's dump request, whose answer moves the controls to what it holds (decision 021) [read:
 * KORG NTS-1 mkII digital kit MIDI Implementation 1.00, 2026-12-08 and 2026-12-12]. Pure.
 */
import type { Panel } from '@yggi/webmidi/panels';
import { channelsOf, parameterControls, sectionGroup, type ImpactClass, type Link, type RemoteControl } from '../sdk';
import { decode7, isProgramDump, programRequest, readProgram } from './program';
import { nts1Face } from './face';
import { NTS_1_MANUAL, NTS_1_MIDI, NTS_1_PART, NTS_1_SECTIONS } from './parameters';

/** Every CC it documents, by number. */
const CCS = new Set(NTS_1_SECTIONS.flatMap((s) => s.parameters.map((p) => p.cc!)));

export const NTS_1_CONTROL: RemoteControl = {
  parts: [NTS_1_PART],
  panel(given): Panel {
    const channel = channelsOf(NTS_1_CONTROL, given)[NTS_1_PART.id]!;
    return {
      id: 'nts-1-mk2',
      name: 'NTS-1 digital kit mkII',
      channel,
      // its keys above, its engines' tabs below: one column, so neither is squeezed beside the other
      children: [
        {
          group: 'nts-1',
          columns: 1,
          children: [
            { type: 'keyboard', id: 'keys', label: 'Keys', low: 48, high: 72 },
            { group: 'engines', tabs: true, children: NTS_1_SECTIONS.map((s) => sectionGroup(s, 5)) },
          ],
        },
      ],
    };
  },
  face: (given) => nts1Face(channelsOf(NTS_1_CONTROL, given)[NTS_1_PART.id]!),
  // what the unit holds, by its current program's dump (a read, 1-4 (1)): each knob and type as the CC that sets it
  async recall(link: Link, given) {
    const channel = channelsOf(NTS_1_CONTROL, given)[NTS_1_PART.id]!;
    const dump = await link.request(programRequest(channel), isProgramDump, 1000);
    if (!dump) return { messages: [], problems: ['no program dump in answer to its request in a second'] };
    const program = readProgram(decode7(dump.slice(7, -1)));
    if ('problem' in program) return { messages: [], problems: [program.problem] };
    return { messages: program.controls.map(([cc, v]) => [0xb0 | (channel - 1), cc, v]), problems: program.problems };
  },
  voices: (given) => [
    {
      id: NTS_1_PART.id,
      label: 'NTS-1',
      part: NTS_1_PART.id,
      channel: channelsOf(NTS_1_CONTROL, given)[NTS_1_PART.id]!,
      role: 'pitched',
      about: 'one monophonic voice: its oscillator, filter and envelope, through its mod, delay and reverb',
      seen: `${NTS_1_MIDI}, 2-1: Note On and Note Off`,
    },
  ],
  controls: (given) => parameterControls('NTS-1', channelsOf(NTS_1_CONTROL, given)[NTS_1_PART.id]!, NTS_1_SECTIONS),
  impacts(given) {
    const channel = channelsOf(NTS_1_CONTROL, given)[NTS_1_PART.id]!;
    return [
      {
        id: 'nts-1-cc',
        impact: 'parameter',
        says: 'sets the program playing; the unit forgets it unless the program is written on it',
        matches: (d) => (d[0]! & 0xf0) === 0xb0 && (d[0]! & 0x0f) === channel - 1 && CCS.has(d[1]!),
      } satisfies ImpactClass,
    ];
  },
  leftOut: [
    {
      what: 'The user units’ edit parameters (NRPN 0:0 … 3:7)',
      why: 'what each sets is the loaded unit’s, named only in its header (USER MODULE INFO, a SysEx request not sent yet); the unit takes no NRPN until its global "MIDI NRPN messages" is on, off by default',
    },
    { what: 'Pitch bend', why: 'recognised, but no panel here bends yet' },
    {
      what: 'Its global dump and its user slots (SysEx 51, 47–4A), and a program sent to it (40)',
      why: 'reads not wired yet; a program or a user unit written to it needs a decision first (decision 004). Its current program is read (10, then 40) and shown, never sent back',
    },
  ],
  sources: [`${NTS_1_MIDI} (cdn.korg.com/us/support/download/files/6b53e7d8bdd72501633c0b78749e04bb.txt)`, `${NTS_1_MANUAL}, its global parameters`],
};
