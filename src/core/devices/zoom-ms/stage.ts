// The MS-70CDR's inside as a stage (decision 196): what comes into its inputs through up to six effects, one after
// another, to its outputs; it has no parts of notes and no mixer. Which effects those are is its patch's, read from it
// (`patch.ts`), so each stands here by its number alone. Read, not run.
import { inp, outp, streamKey, type DeviceStage } from '../sdk';
import { COMMUNITY, MANUAL } from './jacks';

export const MS_70CDR_SLOTS = [1, 2, 3, 4, 5, 6];
/** A slot's id on the stage, its number from 1. */
export const msSlotId = (n: number) => `effect${n}`;

export const MS_70CDR_STAGE: DeviceStage = {
  sources: [],
  parts: [
    {
      id: 'input',
      label: 'Input',
      from: [],
      plays: {
        kind: 'input',
        stream: streamKey('inputs', inp('audio')),
        seen: `${MANUAL}, pp. 4-5: INPUT and OUTPUT, mono or stereo; its effects between them, pp. 24-29; read, not run`,
      },
      strips: [],
    },
  ],
  main: MS_70CDR_SLOTS.map((n) => ({
    id: msSlotId(n),
    label: `Effect ${n}`,
    sub: 'not read',
    says: 'Turned on the pedal: no control change reaches it, and a change sent by SysEx would be saved over the patch.',
  })),
  to: [streamKey('outputs', outp('audio'))],
  seen: `${MANUAL}, p. 33: at most six effects at once; p. 13: each numbered, counting from the right of its display; p. 30, LineSel: its sound goes "to the next effect in order". That its patch's first slot is its effect 1 is taken from ${COMMUNITY}, "effect1-6", not said by Zoom; read, not run (cell-universe#60)`,
};
