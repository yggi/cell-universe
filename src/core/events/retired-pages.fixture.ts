// The seed's pages of the arpeggiator and the step sequencer up to seed 16, kept for the tests that hold format 10's
// migration of them to what the engines played (decision 188): the seed brings cells' own processors in their place.
import { ARPEGGIATOR, STEP_SEQUENCER, type EventEngine } from './processors';

export const RETIRED_PAGES: readonly { readonly slug: string; readonly engine: EventEngine; readonly parameters: Readonly<Record<string, unknown>> }[] = [
  { slug: 'arpeggiator-up', engine: ARPEGGIATOR, parameters: { mode: 'up', rate: '1/16', octaves: 2, gate: 0.5 } },
  { slug: 'arpeggiator-up-down-triplets', engine: ARPEGGIATOR, parameters: { mode: 'updown', rate: '1/8t', octaves: 1, gate: 0.8 } },
  { slug: 'arpeggiator-random', engine: ARPEGGIATOR, parameters: { mode: 'random', rate: '1/16', octaves: 2, gate: 0.35, seed: 7 } },
  {
    slug: 'step-sequencer-acid',
    engine: STEP_SEQUENCER,
    parameters: { steps: [0, 0, 12, 0, 3, null, 7, 0, 0, 12, null, 10, 0, 7, 12, 3], rate: '1/16', octave: -2, gate: 0.5, accents: [1, 3, 9, 15], velocity: 90 },
  },
  { slug: 'step-sequencer-pulse', engine: STEP_SEQUENCER, parameters: { steps: [0, 12, 0, 12, 0, 12, 7, 12], rate: '1/8', octave: -1, gate: 0.6, latch: true } },
];
