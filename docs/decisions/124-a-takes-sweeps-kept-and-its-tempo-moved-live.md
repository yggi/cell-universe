# 124 · A take's sweeps kept on its performance, and its tempo moved live

**Date:** 2026-12-09 · **Status:** accepted, built ([#159](https://github.com/yggi/cell-universe/issues/159), epic [#160](https://github.com/yggi/cell-universe/issues/160); the owner, 2026-12-09: "merged, go ahead", to a voicing's `sweeps` and the live tempo) · Builds on [062](062-one-history-of-the-librarys-changes.md), [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md) and [116](116-a-take-recorded-as-it-plays-its-moves-kept.md); cells' decisions 126 (a take written) and 127 (a played `free()` moved live)

## Context

A take (decision 116) keeps a performance's knob moves only in a visit's memory: the recording it makes holds them as sound, and the performance plays its knobs still.
#159 asks for the moves kept on the performance, so it plays them as they were turned, live and rendered, within 1 % of the knob's range for a 4-bar sweep, kept with an Undo.
cells' decision 126 gave the form: a control's moves as a held line on the piece's grid (`withTake`), a knob given the line by reference (`from seed_saw_bass(cutoff=&v1VoiceCutoffTake)`).
cells' decision 127 gave a played `free()` moved live with no compile (`set`), which the piece's tempo is (`&bar … step=free(120bpm, 72..180)`, as cells' import writes it).

## Decision

1. **A sweep is a knob's line as cells writes it, kept on its voicing**: `sweeps`, each knob by its name, its grid (`step: 64n`, 64 steps to a whole note) and its values, a share at three places a step (`Voicing.sweeps`, `src/core/perform/performance.ts`); a voicing's `parameters` like its `knobs`, so the format stays version 7.
2. **cells writes it; nothing here does** ([decision 003](003-cells-items-are-fragment-files.md)): a take's knob moves, turned in place or moved by a load, go to `withTake` in seconds on the piece the take began as, one knob a call, and the line it returns is kept (`knobTakesOf`, `sweepsOf`, `src/core/cells/sweeps.ts`).
   A knob not set when the take began is given its rest from the instrument's panel, so the line starts where the sound did.
3. **A sweep is kept in whole laps, at least one**: cells writes a line a step past the last move, rounded up to whole notes, so a line as written would drift against a loop of a different length; it is cut to its whole laps, and a take shorter than a lap holds its last value to the lap's end.
4. **It plays by going back through `withTake`**: wherever the piece is written (live, rendered headless), each sweep is given as moves on its grid at the performance's tempo, and cells writes the same line again (`sweptPiece`); a sweep is in musical time, so a performance played faster sweeps faster.
   A knob swept is an argument of its voice's line, at its share or its sweep's first value, so cells has a knob to give the line.
5. **Keep its sweeps** is the take's action: its sweeps go onto the voices, and onto the performance's page where it is one, with an Undo as every change to the library (decision 062).
6. **A swept knob turned by hand is the person's again**: its sweep is let go and the piece written anew without it (a load, on its beat); **swept ×** lets it go without turning.
7. **The tempo moves live**: a performance played alone on cells' shell sets its tempo with no compile, from where the shell says it is heard, the transport following from there (`tempoLive`, `LivePiece.set`); a tempo past the range the piece was written with (0.6 to 1.5 times its start, as cells' import writes it), a part laid from the score, or a device leading plays it again as changed.
   A tempo set goes on through a load written at the tempo it began at (measured: a load after a set is the set's sound within −150 dB), so a knob a load moves keeps the tempo the person moved to.
   A tempo move is kept in the take, and its replay headless sets it where it was set.

## Measured

- A 4-bar sweep made at 30 Hz (up the range over two bars, down over two, at 120 bpm), written as a sweep: 64 values a bar, against the moves as held, every millisecond, under 1 % of the range (`sweeps.test.ts`).
- Played from the sweep kept, the piece is the text `withTake` wrote from the take's moves, cut to its lap; the bass is heard brighter where its cutoff has swept up than the same notes at its start's cutoff.
- A take with a tempo set and a load after it, replayed headless, is the shell's blocks sample for sample (`take.test.ts`).
- The seed's end-to-end run: an 8 s take on Zelluläre Aktivität with the cutoff swept by a controller at 30 Hz, its sweeps kept (4096 steps of `64n`: its lap is 64 bars), read back from its page after a reload, played live, and its tempo moved with no new start.

## Consequences

- A sweep is long: a step a 64th note, held to a whole lap, on one line of the page's frontmatter; shortening a line that repeats is left to cells' Shorten.
- A take whose tempo moved writes its sweeps on the grid of the tempo it began at; a sweep made across a tempo move is placed by seconds there.
- A take's tempo moves are not kept on the performance: cells' decision 126 leaves a `free()` read as notes start unwritten; writing one is yggi/cells#1102.
- Swing is not in the text (it is the app's timing of a score's notes), so a swing moved plays the performance again.
