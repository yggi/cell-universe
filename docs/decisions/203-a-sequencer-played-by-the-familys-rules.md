# 203 · A sequencer played by the family's rules

**Date:** 2026-12-23 · **Status:** proposed, built (the owner, 2026-12-23: "the same cells-sequencer in cells-universe as event processor and on microcell. both exposed through the same ui in cells-universe and usable on the device", and on the proposal: "decision: all as recommended")

## Context

The Sequencer, one piece of cells, was two instruments.
On a microcell device it had switches (what runs it, when a key moves it) and its steps drawn at its node (decision 200).
On a stage here it was a piece run over a score's notes like any other processor: no steps to see, no switch, a demo pattern of its own.
How a sequence starts, stops and follows a key was written down nowhere but in microcell's `processor.h`.

## Decision

1. **How a sequencer is played is a contract of the family**, `contracts/sequencer/` in yggi/music-commons, with its vectors: `run` (transport, gate, trigger) and `transpose` (off, beat, bar, loop).
   Here it is `PlayRules` (`src/core/perform/play-rules.ts`), held to a copy of the vectors; microcell's processor is held to the same.
   The steps stay cells' (the free braids of its Sequencer, read by `src/core/cells/sequence.ts`); the rules are no part of the language.
2. **One face for both**: `src/app/stage/SequenceFace.svelte` draws a sequence for a device's channel and for a stage, its steps, its controls, "Steps from a score…"; `SequencerFace.svelte` adds the two switches of a stage's own.
3. **Kept as a stage's values**: `run`, `transpose` and the steps' braids are values of the processor where it is used (decision 186), so nothing about the library's format changes. Unset, it runs by trigger and moves on the beat, as on the device.
4. **A score's part through a sequencer plays its keys**: the part's notes start it, stop it and move it by the switches; of a chord the lowest key counts (`sequencedScore`, `src/core/cells/sequencer.ts`).
5. **A live part and the keys by hand** run it here, on the play's clock where a play is on and on a clock of their own at the stage's tempo where none is (`src/app/sequencer-run.ts`, `play-clock.ts`), laid 60 ms ahead. The step heard is lit.
6. **By hand on a score's part, transport acts as gate**: the part itself is already playing the sequence, and a second one beside it with no key held would double it.
7. **The seed's Sequencer brings no pattern** (seed 25): its steps are empty, and it is no longer an audition.

## Why

- **A contract rather than shared code**: the firmware is C++ and the app TypeScript; what must be equal is what is heard, and vectors say that.
- **Outside cells**: a key held or a transport started is the host's; the piece stays a tape of steps that any host plays.

## Limits

- A play kept with the old Sequencer and no steps of its own is silent until steps are set: the demo pattern it played is gone. One with steps set starts and stops with its notes now.
- One note a step, no ties, no recording: the next steps of the proposal.
- Rendered into samples or into a file, a score through a sequencer follows the same rules; a sequencer amid other processors on a live part takes the notes after those before it.
