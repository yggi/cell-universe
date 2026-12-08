# 105 · Instruments of cells with knobs, and cells' pieces performed on them

**Date:** 2026-12-08 · **Status:** proposed: built in its first rung ([#154](https://github.com/yggi/cell-universe/issues/154), epic [#160](https://github.com/yggi/cell-universe/issues/160)); a voice's `knobs` in a performance's `parameters` is an optional key and waits on the owner's word (the owner, 2026-12-08: "we can keep the voices on the keys, (like on a real instrument), but we provide/require an absolute ('tuned') interface … voice/instrument details seem to be the key here … we can start clean with a score and instruments purpose-built for this issue … changing values live without recompiling is the essence here, the crux … ignore the default band, use the signature form … yes, performance it is, drop arrangement") · Builds on [003](003-cells-items-are-fragment-files.md), [052](052-cells-instruments-and-where-effects-go.md), [069](069-a-score-performed-part-by-part.md) and [071](071-the-librarys-recordings-handed-to-cells.md)

## Context

The seed's instruments of cells (decision 052) were pieces: a seed score played `from` an instrument of cells' library, so an instrument page was a demo of one, not an instrument a performance could take, swap or turn.
cells already holds what an instrument needs: a fragment's signature is its panel (cells' decision 067), its optional parameters each a cell a caller passes, a `free()` cell a value a piece holds; a head's `loop=C4` makes a copy absolute (decision 052).
The owner asked for cells' example pieces in the seed, instruments for them, a performance that swaps and turns them and is kept, and a recording rendered from it.

## Decision

1. **An instrument of cells is a fragment page** (`kind: instrument`, `engine: cells`, an `id:`), its block the instrument, its head the voice, its signature's optional parameters its **knobs**: each a cell holding one number from 0 to 1, its default, read off what cells compiles (`panelOf`, `src/core/cells/perform.ts`); a page is an instrument by its fragment's id, or a piece by its first `from` line as before (`instrumentOf`).
2. **A kit is a collection** (`* from style=…`, no signature): its members voices named as cells' MIDI import names General MIDI's drums (`bd`, `sd`, `hh` …), each on its key; a drum it lacks is lent by cells' `gm_kit`.
3. **A performance's voices of cells are one cells piece** (`performancePiece`): every part on an instrument of cells a track of one MIDI file read by cells (`cellsFromMidi`), each voice's line replaced by `fromLine` with the head `loop=C4`, so a part plays its keys as written on any instrument (the absolute interface), and an instrument keeps its own register as its `loop=`; drums on channel 10 to the kit.
4. **A voice's knobs are its `from` line's arguments** (cells' decision 123): `&v1Voice loop=C4 from seed_saw_bass(cutoff=0.9)`, so the text is what the performance holds, and a live player turns each by its address (`v1Voice.cutoff`, cells' #1077) with no `free()` written; a knob a renderer can't move live (one read as the piece is built, such as an envelope's attack) is said, and a load moves it. A knob at 0 is written 0.001, since cells folds one written 0 to its range's bottom, where no turn moves it.
5. **A performance keeps a voice's knobs**: `parameters.voices[].knobs`, a map of a knob's name to a share from 0 to 1 at three places; a knob left out rests at the instrument's default; an instrument changed drops them.
6. **Played**, the voices of cells render together in cells' worker (`perform`, `src/web/cells/`), the instruments' pages filed for the render so one written since the layer was filed is heard, up to cells' 30 s; **rendered**, the same piece whole, at its length, into a recording under `recordings/rendered` (tags `rendered`, `cells`, `performance`, its source the score), the parts on a device or this browser left out and named.
7. **The seed** (`SEED_VERSION` 6): four instruments of cells with two knobs each, at least one of each turned live, each with a `range=` where it sounds good (cells' decision 123), written for this (`saw-bass`, `square-lead`, `soft-pad`, `fm-piano`, `src/core/seed/instruments.ts`), a kit of the seed's nine drum recordings by hash (`seed-kit`); four of cells' examples (Zelluläre Aktivität, BWV 847, Cellular Brothers, Hypercell) as MIDI scores written by cells' `pieceMidi` under `scores/seed/pieces/`, each with a performance on those instruments under `processors/seed/` (`src/core/seed/pieces.ts`).

## Consequences

- An instrument of cells' library or the person's own fragment is an instrument here as the seed's are; a piece page of seed 2 to 4 still plays as decision 052 said.
- A performance's page may carry `knobs` per voice; a reader that doesn't know it passes it by, so the format stays at version 7.
- The examples' scores stand until cells writes its pieces as a score and instruments of their own ([cells#1076](https://github.com/yggi/cells/issues/1076)).
- Two drum parts on two kits share the first kit; a part on a kit plays its members by key.
- A knob's sweep kept, a knob on a MIDI controller and live playback without a render are the epic's later rungs ([#155](https://github.com/yggi/cell-universe/issues/155), [#156](https://github.com/yggi/cell-universe/issues/156), [#159](https://github.com/yggi/cell-universe/issues/159)).
