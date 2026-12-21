# 188 · Processors in cells, played into devices

**Date:** 2026-12-20 · **Status:** accepted, built (the owner, 2026-12-20, on the stage thread: "I am in favor of retiring our custom processor engines (arpeggiator and sequence) in favor of cells … a few general and powerful processors instead of a bunch of one-trick-pony demonstrations"; on the proposal: a cells processor into a device "great", the engines' migration "yes, format change accepted", a multistomp as a stage "yes, together with the other format change", transpose "should also be a cells piece, with controls, an event processor like the others") · Builds on [059](059-event-processors-written-in-cells.md), [066](066-the-event-engines-retire-into-cells.md), [133](133-a-setups-patch-chains-through-pages-of-cells.md), [183](183-one-event-processor-contract-chains-of-three.md) and [186](186-format-9-stages-with-their-own-values.md)

## Context

cells v0.39.0 writes the processors once (`docs/language/processors.md`): an Arpeggiator, a Sequencer, Chords and a Transpose over `&in` (a score's harmony or the keys held, `withHeldNotes`'s `into`), `&inNotes` (a score's notes as one mix) and their controls, each a `free()`.
A processor of cells passed only into an instrument of cells: a chain into a device needed every processor to run here (decision 183), and the arpeggiator and step sequencer were engines of cell-universe's writing older cells pieces.

## Decision

1. **The seed brings cells' processors** (seed 17): the Arpeggiator, the Sequencer and Chords as pages of `engine: cells` (decision 183, point 5), played out on a voice of their own to be heard on their page.
2. **A processor may read a score's notes**, `&inNotes`, its stand-in's lines named `&in…` giving way to the score's and the drums left out (`processorPiece`): cells' Transpose.
3. **A processor of cells plays into a device** (`src/core/cells/keys-out.ts`, `src/app/keys-out.ts`): a chain's last processor may be one of cells into a device, those before it run here. The keys after those are its input; its plan is made anew at each key struck or let go, the harmony struck there (`struckAnew`), and the notes it plays are sent a little ahead (80 ms, read each 20 ms), timestamped, on the channel of the last key struck, each a MIDI key from its pitch and a velocity from its level. A processor of cells still passes into no other processor.
4. **One format change, version 10** (`toVersion10`, `pageV10`): the arpeggiator's and the step sequencer's pages are written in place as pages of cells, cells' own Arpeggiator or Sequencer set to their parameters, note for note what they played (`cellsOfEngine`); the transposition becomes a stage of the seed's Transpose page, its `shift` (played here as before, a fast path); a stage of audio may name a device, sent out of an interface and back (`src/app/hardware-stage.ts`, its program its one value). The seed brings no engine pages but the autochord's.
5. **A processor of events' controls on its card** where it is used (decision 186's values): every `free()` of its piece, written into its text as it is run (`withStageValues`); the Transpose's card keeps its own face.

## Why

- One processor plays anywhere a piece of cells plays: on this computer's cells, over a score, into a device, and on a device reading cells (microcell) once its reader takes profile 2.
- cells plans the notes: a figure starts again at the key struck as it does on cells' own player, and a host adds no timing of its own.

## Consequences

- Chords plays from the keys held since cells#1234 (pinned at cells' main past v0.39.0 till its release): one step that lasts, struck again at each key struck or let go. The seed brings no autochord page from seed 18; the owner chose (2026-12-21) to keep a library's own autochord pages on the engine, run here, rather than convert them: Chords strikes one chord on the lowest key, where the autochord struck one a key, and has no open voicing nor harmonic minor.
- A processor's notes reach a device 20 to 80 ms after they are planned, read ahead; a key struck is heard at the processor's next step, as on cells' own player.
- Keys played by hand on a lane play its first processor with the values its card sets there, its latch too; an instrument page's "Its keys play" has no card and plays the processor's own.
- A fader for each output waits for a submix of the outputs: one audio context reaches one output today.
- `tools/seed/e2e.mjs` holds D4 through cells' Arpeggiator into the Circuit Tracks: D and the D above in turn on Synth 1, each let go, nothing once D4 is let go.
- From cells v0.40.0 (seed 19): the Sequencer is a copy of cells' `lane` (each step's note, velocity, gate, chance and ratchet a braid, swing, a cutoff lock), the Euclid and the Scale lock (`snap=`, over a score's notes) join, and Chords leads its voices (`lead`) and offers a chord on each note held (`each`); a line stepped by the keys held ties by default. Into a device, each key's plan takes over as cells' live player does (`takeover`: led from the chord sounding, tied tones held, the rest let go).
- From cells v0.40.1 (seed 20): Chords' shape is turned through its inversions and spread open by octaves of the key (`invert(&shape, n)`, `spread`, cells#1247, #1272), each a control; the takeover into a device is cells' own (`takeover`, `lastingAt`, cells#1273), and a held chord lays in milliseconds (cells#1274).
