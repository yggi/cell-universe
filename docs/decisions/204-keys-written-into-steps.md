# 204 · Keys written into steps

**Date:** 2026-12-23 · **Status:** proposed, built (the owner, 2026-12-23: "mode: record from input. notes on the input are put on the current step (when playing, works also as step-edit when stopped, a step can be selected …)", and on the proposal: "decision: all as recommended")

## Context

A sequence was drawn, or taken from a score (decisions 200 and 203).
It could not be played in.

## Decision

1. **Record is a switch of its own on the sequence's face**, for a score's part, a live part and a device's channel alike; it is no fourth way to run.
   One sequencer records at a time, and none whose face is closed.
2. **While it plays, a key goes to the step nearest** to where it was struck, beside the notes there; held for more than a step and a half, its note lasts over the steps it was held through.
3. **While it stands, a key goes on the step chosen**, by the numbers over the steps; once every key is up the next step is chosen, so a chord goes on one step.
4. **Recording adds.** With "Keys toggle notes", a key whose note is on the chosen step takes it off, and the step stays chosen.
   "Clear step" makes the chosen step a rest, "Clear" the whole pattern, and puts its transposition back to C4.
5. **While it records, keys only write**: they don't start, open or move the pattern, which runs with the transport over C4.
   A key is heard as it is struck, and the pattern doesn't strike it again on the step it was just written on.
6. **A note is kept counted from C4**, less the pattern's own transposition, so it comes round at the pitch it was struck.
   The step takes its velocity, the hardest where several are on it; as hard as 100 is a full step, the level the play rules give a pattern no key says one for.
7. **What plays the part writes it**: its inputs, the computer's keys on the part chosen, and a keyboard under the steps.
   A live part's own chain runs while its play stands, for as long as it is recorded.
   A device's channel takes any keyboard connected here and the device's own pins.

The rules are `src/core/perform/step-writer.ts`; who records is `src/app/step-recording.svelte.ts`.

## Why

- **Nearest, not next**: a hand is early as often as late, and a note put on the step after is heard as wrong.
- **Its own switch**: any way of running can be recorded into, and leaving it brings back what it was.

## Limits

- On a device's channel a key is heard only as its step comes round: played into the channel it would start the pattern or move it.
  The device's own pins still play the channel by its switches while they write.
  Recording on the device itself comes with editing steps there.
- The place on a device's clock is read over USB a few times a second and reckoned between; how near that is has not been measured on hardware.
- A score's part writes into a pattern its score's notes play; where they leave it silent, a key goes by the transport.
