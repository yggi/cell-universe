// The EP-133's inside as a stage (decision 196): its sequencer, its own pads and its MIDI in into its four groups, told
// apart by note on its one channel; its input beside them; the one effect chosen that all of them send to; the
// compressor the whole mix passes. From TE's guide (teenage.engineering/guides/ep-133, os 2.5, read 2026-12-23), not run.
import { inp, outp, streamKey, type DeviceStage, type StagePart } from '../sdk';
import { EP133_GROUP_NOTES, EP133_GROUPS, type Ep133Group } from './face';

const GUIDE = "TE's EP-133 guide";

/** A group's twelve pads, by its voice's id. Its fader's level and its send to the effect are told by no message (14.5). */
const group = (g: Ep133Group): StagePart => ({
  id: `ep133:${g}`,
  label: `Group ${g}`,
  note: `notes ${EP133_GROUP_NOTES[g]}–${EP133_GROUP_NOTES[g] + 11}`,
  from: ['sequencer', 'midi'],
  channel: { part: 'ep133' },
  plays: { kind: 'own', label: 'Twelve pads', sub: 'a sound each', says: 'Each pad’s sound, level and pan are set on the device, in sound edit.' },
  strips: [{ label: `Group ${g}`, said: 'by its fader' }],
});

export const EP_133_STAGE: DeviceStage = {
  sources: [
    { id: 'sequencer', label: 'Its pads and sequencer', sub: 'the project it is on' },
    { id: 'midi', label: 'MIDI in', sub: 'USB, MIDI in', streams: [streamKey('usb', inp('midi')), streamKey('midi-in', inp('midi'))] },
  ],
  split: {
    title: 'Groups',
    by: 'by note',
    says: 'Each note goes to a pad of the group its number is in, all on the one channel; in keys mode every note plays the sound chosen on it.',
  },
  parts: [
    ...EP133_GROUPS.map(group),
    {
      id: 'input',
      label: 'Input',
      from: [],
      // (whether it is heard dry as well isn't said, so only its way through the effect is)
      plays: {
        kind: 'input',
        stream: streamKey('input', inp('audio')),
        by: 'fx',
        seen: `${GUIDE}, 11 effects and 11.8 live input fx: the input jack sent to the chosen fx by knob Y in main mode; read, not run`,
      },
      strips: [{ label: 'Input', said: 'by knob X in main mode' }],
    },
  ],
  sends: [{ id: 'fx', label: 'FX', sub: 'one of six, chosen on it', parameters: ['fx-x', 'fx-y'] }],
  main: [
    {
      id: 'compressor',
      label: 'Master compressor',
      sub: 'drive, speed',
      says: 'Set on the device: SHIFT and FX, then drive on knob X and speed on knob Y. No message sets it.',
    },
  ],
  to: [streamKey('output', outp('audio'))],
  seen: `${GUIDE}, 4.5, 8.3 and 9.4 the fader a group's level; 11 effects, one chosen and every group sent to it, 11.8 and 11.9 the mix through a master compressor; 14.1, 14.2 and 14.5 its notes and controls. What leaves by USB is not said there. Read, not run`,
};
