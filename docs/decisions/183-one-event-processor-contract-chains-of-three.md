# 183 · One event processor contract, chains of three

**Date:** 2026-12-18 · **Status:** accepted, built (the owner, 2026-12-18: "interface … with (arbitrary) event-processors (step sequencer, arpeggiator, autochord, ...)", "a processor has knobs and a widget"; "go ahead with step 5" of #339) · Builds on [049](049-the-seed-and-the-tools-on-it.md), [059](059-event-processors-written-in-cells.md), [066](066-the-event-engines-retire-into-cells.md), [133](133-a-setups-patch-chains-through-pages-of-cells.md), [166](166-a-part-goes-through-a-processor-and-every-processor-plays-over-held.md) and [182](182-this-computers-surface-a-controller.md)

## Context

The arpeggiator and the step sequencer were engines that write a cells piece (066), run in cells' worker over a score and on cells' live shell over the keys held (131, 166). A setup's chain ran from a device through at most one processor into an instrument of cells (133). Nothing ran note for note here, so nothing could go between a controller and a device.

## Decision

1. **One contract, `EventProcessor`** (`src/core/events/processors.ts`): an id, its parameters as data (the knobs a surface draws), and how it runs: `piece`, the cells piece its values write (timed by cells: the arpeggiator, the step sequencer), or `live`, a run here (a key in, its notes out at once), or both; and `widget`, a surface of its own where it has one (`steps`: the step sequencer's grid). `EventEngine` is its older name.
2. **The autochord runs here**: a key in, the chord of a scale built on it out (a triad, a seventh or a ninth; close or open), the key its lowest tone, a key off the scale moved down onto it; a tone two held chords share sounds until both are let go. The seed has one, `processors/seed/autochord-c-major` (seed 13).
3. **Over keys and over a score alike**: a processor that runs here plays a score as its keys would be played (`overNotes`: each note struck and let go in time), so its page, an audition and _Save as a score_ work as an arpeggiator's do.
4. **A chain runs through up to three processors in a row** (`MAX_THROUGH`): processors that run here first, in order, each taking what the one before gave; one in cells last, into an instrument of cells as before (131). Where every processor of a chain runs here, it may end on a device, played there as a crossing's notes are (the person's, on the note's channel). A fourth processor, a loop, and a processor of cells passing on into another processor or a device are said as problems, except into a device that runs a chain of processors of cells itself, as many in a row as it runs ([217](217-a-devices-chain-of-cells-processors.md)).
5. **cells' own processors** (cells v0.39.0, `docs/language/processors.md`; the owner, 2026-12-20: retire the engines for cells, a few general processors): the seed brings cells' Arpeggiator, Sequencer and Chords (`processors/seed/arpeggiator`, `sequencer`, `chords`, seed 17), each control a `free()`, played out on a voice of their own to be heard on their page. A processor may read a score's notes as one mix, `&inNotes` (cells#1220, `cellsFromMidi`'s `notes`), its stand-in's lines named `&in…` giving way, the drums left out (`processorPiece`): cells' Transpose. Neither the Chords nor one over `&inNotes` is played by hand (`throughPiece`): the keys held strike no change for `step=&in` to start a chord on. The engines retire, and their pages move to these, with the format change that follows.

## Why

- **One shape for every processor**: a surface draws any processor's knobs from its parameters, and the play shell (#339 step 7) can treat each the same, whichever runs it.
- **Cells stays cells (decision 003)**: a processor written in cells still runs in cells; nothing here re-parses or composes pieces, so a chain holds one piece of cells at most, its last.
- **Into hardware**: a processor that runs here goes between this computer's keys or a controller and a synth, as an autochord in front of a Circuit Tracks.

## Consequences

- A step grid for `widget: steps` is drawn by the play shell (#339 step 7); until then the step sequencer's steps are a parameter.
- An arpeggiator that runs here (timed by the app's clock, into a device) would be a second `live` processor; follow-up.
- `src/core/events/autochord.test.ts` and `src/core/setups/chains.test.ts` hold the contract and the chains; `tools/seed/e2e.mjs` plays D4 from this computer's keys through the seed's autochord into the Circuit Tracks: Dm7 on Synth 1, struck and let go.
