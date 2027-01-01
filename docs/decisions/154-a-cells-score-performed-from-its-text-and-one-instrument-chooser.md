# 154 · A score of cells performed live from its own text, one chooser for instruments, and the part chosen lit

**Date:** 2026-12-12 · **Status:** proposed and built (the owner, 2026-12-12, wrapping up the universe part of #160: "can we perform a cells score on cells instruments live, without pre-rendering now?"; "a better selector for instruments, the drop-down list becomes unwieldy fast (as a shared component). currently selected part should be visually highlighted. look at it at horizontal tablet layout, left sidebar 25%") · Builds on [003](003-cells-items-are-fragment-files.md), [069](069-a-score-performed-part-by-part.md), [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md), [114](114-a-performance-played-live-on-cells-shell.md), [116](116-a-take-recorded-as-it-plays-its-moves-kept.md), [140](140-the-seed-pieces-play-on-cells-own-instruments.md) and [061](061-a-ui-layer-staged-for-cell-ui.md)

## Context

A performance's voices of cells already played live on cells' shell (114), but never from the piece: the seed's six pieces reached a performance only as MIDI that cells had written ahead of time (`pieceMidi`, 140), and a performance read those notes back into cells (`cellsFromMidi`) as one long literal piece.
The piece's own sections, its gestures over the form (`cutoff=&sweep`, a riser) and its tempo were lost on the way, and a 2:40 piece compiled as 2,000 notes.
A part's voice was chosen in a `<select>` of every target, which grew to 30 lines once the seed brought cells' 21 instruments, and nothing said which part the keys, the knobs and an added note were for: each had a picker of its own.

## Decision

1. **A score of cells keeps its text beside its notes.** A seed piece's score page holds its piece's text as its ` ```cells ` block (`SEED_VERSION` 9), and its MIDI stays what cells' MIDI out writes, a track a voice: drawn, edited, and sent to a device or this browser's synth.
2. **A performance on instruments of cells alone plays that text, live** (`src/core/cells/score-text.ts`, `perform`): each part is the voices of the piece its track names (`bd(A1) sd` is `bd` and `sd`; `hookV_hookA` a head of `hookV`), and the `from` line that takes them is written again by cells' `fromLine` with the instrument the part is on: its loop and tags kept, an argument the new instrument has kept, its knobs written over the score's, a head of several kept by name, a drum the kit lacks lent by cells' kit, and a part with no voice `off`.
   The rest of the text is the score's: nothing is rendered first and no MIDI stands between.
   A knob turns its voice's cell live (`bass_cutoff`), one a load moves swaps the text on its beat, and the tempo moves its own played `free()` in bpm (`tempoOf`), as 114, 122 and cells' 127 do for the notes' piece.
3. **Else it plays its notes, and says why**: a part on a device or this browser, a part moved or doubled, a loop, a sweep, a tempo past what the text allows, or a part its text writes itself rather than takes `from` an instrument (Bach's five synths).
   The performer says which it plays under its transport; nothing else about it changes.
4. **One chooser for where notes are heard** (`src/ui/Chooser.svelte`, staged for cell-ui, 061; `TargetPicker`): a button naming the voice and what it belongs to, opening a search, a chip for each group and each tag (`bass`, `pad`, `drums`, `cells`), what fits the part first (`suggestionsFor`: drums for drums, else named for its range), then every voice under its device or this computer; arrows, Enter and Escape.
   The seed's copies of cells' instruments are tagged by what their ids say they play (`zell_bass` bass, `synthpad` pad).
5. **The part chosen is one, and lit**: each part is a line with its voice's chooser on it; a tap on its name chooses it, lit in its own colour, its voices, transposes and knobs open under it, the keys below playing it, a note added on the roll going into it, and its notes lit on the roll while the others' fade.
6. **The transport is one band**: play, take and loop, then tempo, swing and the whole moved, one line at a tablet's width with the library at a quarter of it.

## Consequences

- Five of the seed's six pieces perform from their text; Bach's plays its notes, since its voices are its own lines.
- A take of a performance from its text keeps its moves and renders headless as any take, and its knob moves are kept as sweeps on its notes' piece (124), on the same grid; a performance with a sweep then plays its notes until a text carries sweeps.
- A score's text and its notes can part: edit one and the other stays. A performance plays the notes where the notes are being edited, and plays the text only where the text names every part.
- The end-to-end runs choose a voice in the chooser (`chooseIn`), a part by its name (`Choose …`), the whole moved in the transport's list.
- A play that loops plays that text with its bar's `laps=` left out (`endlessText`), so it goes round with no end; one that doesn't keeps it and ends itself, and Loop turned on as it plays swaps the endless text in on its beat (#417).
- A piece page with no MIDI beside it is performed the same way (#520, `src/app/pieces.svelte.ts`): cells' MIDI out of its text is made in the worker as the page opens, held while it is open and never kept, and stands where a score's file stands.
  It is as long as cells takes the piece to be: whole where it ends, once round with the rest it ends on where it loops, a minute where it does neither.
  Each part starts on the instrument its text takes for it where the library has it, by its id, else on the seed's default for it (140), else on one that fits it.
  The person's fragments and recordings its text names go to cells with it.
  Its notes edited are saved as a score of the person's, the piece left as it is.
- Left: this computer's Keys on the chooser too.
