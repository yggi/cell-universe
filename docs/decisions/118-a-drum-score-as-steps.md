# 118 · A drum score as steps

**Date:** 2026-12-09 · **Status:** accepted, built ([#158](https://github.com/yggi/cell-universe/issues/158)'s first rung, epic [#160](https://github.com/yggi/cell-universe/issues/160); the owner, 2026-12-09: "go ahead 158") · Builds on [049](049-the-seed-and-the-tools-on-it.md), [059](059-event-processors-written-in-cells.md), [069](069-a-score-performed-part-by-part.md), [071](071-the-librarys-recordings-handed-to-cells.md), [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md), [114](114-a-performance-played-live-on-cells-shell.md) and [116](116-a-take-recorded-as-it-plays-its-moves-kept.md)

## Context

The owner asked for a drum sequencer filled with drum samples, and an arpeggiator with a piano, as voices of a setup.
The seed already had a kit of its nine drum recordings on General MIDI's keys, an instrument of cells (decision 105), its drum scores, and an arpeggio written in cells (decision 059); none could be written step by step.
#158 bounds it: the kit plays a seed drum score with every note sounding.

## Decision

1. **A drum sequencer is a drum score seen as steps**: a score whose notes are all on General MIDI's drum channel shows a grid, the kit's nine drums its rows (and any other drum it plays after them, named by General MIDI), its sixteenths its steps, a tap a hit (velocity 100) or a rest (`drumSteps`, `toggled`, `withBars`, `src/core/midi/steps.ts`; `src/app/StepGrid.svelte`).
2. **A pattern is an ordinary score page**: the grid is written back as the score's own MIDI file, each hit a sixteenth on channel 10 and the file whole bars long (`drumMidi`); no new kind, and the library's format is unchanged.
3. **It is saved in place**, the page's `hash` and facts as the new file reads, an Undo away (`rewrittenScore`); a seed's score is saved as a pattern of the person's own in `scores/patterns/`, so the seed's pages stay the seed's (decision 049).
4. **It is played by what plays its drums**, the performance on the score's page (decision 069): the seed kit by default, a device's drums or any other.
5. **A step struck while it plays live is heard where it is struck**: the piece written anew from the changed score and swapped in on its beat, as a knob a load moves (decision 114), kept in a take as a load (decision 116); where a part plays on a device or this browser, or the length changes, it plays again as changed.
6. **The step heard now is marked** from the playhead, and a note between two steps is read onto the nearer and said, since saving moves it there.
7. **Changes not yet saved outlive the view** for the visit, by who plays the score, and are left behind once the file is saved or read anew (`src/app/step-edits.svelte.ts`).
8. **The arpeggiator on a piano is the arpeggio written in cells over a score, performed on the seed's FM piano**: built by decisions 059 and 105, now checked end to end.

## Consequences

- The seed kit sounds every note of the seed's three drum scores from its own members (a unit test), and each reads as its grid and writes back as it was.
- The seed's end-to-end run strikes two steps of the breakbeat while it is recorded as a take, with no new start: the take is its moves rendered headless sample for sample, its two loads among them.
- Played from a device's pads or a keyboard as it is played, the kit and the arpeggiator wait on cells taking live notes (yggi/cells#1053, yggi/cells#1074's rung 4): #158's next rung.
- The grid is sixteenths in the score's meter: a triplet or a flam is moved onto a step when saved, and said; two hits of one drum on a step are one, the louder; a hit's length is a sixteenth.
- Any other score's notes are edited the same way on its large roll ([#235](https://github.com/yggi/cell-universe/issues/235) item 3, 2026-12-12): Edit notes, then a tap on a note takes it away and a tap beside one adds one in the sixteenth the tap falls in, in the part and of the length chosen, velocity 100; the file is written back with every other event of every track as it was (`withNotes`, `stepAt`, `src/core/midi/notes.ts`), heard as edited, saved in place or, for a seed's, as a score of the person's own in `scores/` (`src/app/score-save.ts`, shared with the steps). A cells score's text was already edited on its page (decision 041).
