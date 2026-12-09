# 114 · A performance played live on cells' shell, its knobs turned as it plays

**Date:** 2026-12-08 · **Status:** accepted, built in its first rung ([#156](https://github.com/yggi/cell-universe/issues/156), epic [#160](https://github.com/yggi/cell-universe/issues/160)); its live recording is the next (the owner, 2026-12-08: "changing values live without recompiling is the essence here, the crux"; then "go ahead 155 and or 156") · Builds on [067](067-one-playback.md), [069](069-a-score-performed-part-by-part.md) and [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md)

## Context

Decision 105 played a performance's voices of cells by rendering them offline, up to 30 s, and played the render again whenever a knob turned.
cells v0.35.2 brought a live player and a host shell for the browser (its decisions 122 to 124): a worker renders blocks, an AudioWorklet plays them from a ring (cells' default about 70 ms deep, this app's 46 ms since decision 116), and a knob turns from the next block with nothing compiled again.
cell-universe is the first host to take the shell (yggi/cells#1074 rung 3).

## Decision

1. **The voices of cells play live** on cells' shell, on the app's own audio context and output: one shell for each play, its piece its first load, so the piece starts where the shell does (`src/web/cells/live.ts`).
2. **The piece goes round with no end** (the import's `laps=` left out, `endless` in `performancePiece`), its lap its bars at the performance's tempo; that lap is the lap of the whole performance, so a device's parts loop with it.
3. **Where its first frame played is read off the worklet's own report** (`stats().clock`: the player's frame at the context's frame), and the rest of the performance is laid against it: this browser's synth by the context's clock, a device's MIDI by `performance.now()` read at the same moment (`playParts`'s `live`).
4. **A knob turned while it plays is heard a ring's depth later, in place**: by the cell cells names for it (`knobCellOf`: `v1` and `cutoff` give `v1Voice_cutoff`) where cells moves it live; one cells reads as the piece is built (an envelope's attack) writes the piece anew and swaps it in on its beat, its turns settled first (200 ms). Nothing plays again from the top; a change other than a knob still does.
5. **A voice whose instrument plays recordings** (the seed's kit) plays live with the rest: the shell's worker reads the library's recordings its voices name and hands them to cells' `serve` (yggi/cells#1097, pinned at its merge commit until a tag carries it, `CELLS_PIN`).
6. **The shell's worker is this app's** (`src/web/cells/live.worker.ts`): cells' `serve`, its `from` lines resolved through the instruments' pages handed it in messages of its own beside the shell's, and the recordings its voices play.

## Consequences

- A performance starts about 200 ms after Play (the seed's end-to-end run on Zelluläre Aktivität), and its voices of cells sound to its end, not 30 s.
- A device's tempo is not followed while voices of cells play live, as it isn't while a render plays.
- The headless render to a recording (decision 105) stays as it was; a live recording of what plays, knobs turned and all, is #156's next rung.
