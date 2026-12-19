# 187 · Cells for every score

**Date:** 2026-12-19 · **Status:** accepted, built (the owner, 2026-12-19: "we should use cells for everything. a midi score has a cells-player that exposes tempo, swing, parts. an empty score is an empty cells-score with &bar and &tempo (and even &meter). we can easily add a click-track, fitting for the meter"; on the plan: "go ahead") · Builds on [154](154-a-cells-score-performed-from-its-text-and-one-instrument-chooser.md), [185](185-one-stage-for-every-page-that-plays.md) and [186](186-format-9-stages-with-their-own-values.md)

## Context

A score of cells played live from its own text (decision 154): its parts put on instruments by writing their `from` lines anew, its tempo the bar's `free()`, set as it plays.
A MIDI score had no text, so it played from its notes, rendered: its transport two numbers of the play (decision 186, point 6), its swing applied to the notes.
Cells' own MIDI import (`cellsFromMidi`, `free: true`, a line a track) gives every seed MIDI score back exactly: no note moved onto its grid, none dropped, in 3 to 60 ms.

## Decision

1. **A MIDI score has a cells player**: cells' import of it, a line a part (`&part0`, by its place), its bar's tempo a `free()` and its swing one beside it (`swing=8n:free(.5, .5..0.75)`), each melodic part's voice taken `from` an instrument (`zell_lead` until one is chosen), a part of drums its drums from cells' General MIDI kit (`gm_kit`). It is made when the page opens (`cellsPlayerOf`, `src/core/cells/player.ts`), never kept: the MIDI file stays the score. The stage plays it as it plays a score of cells, its parts on their instruments, a device's part from the notes beside it.
2. **No player where it would change the score**: a file whose tempo changes as it plays, one the import moves or drops a note of, plays from its notes, as before, and says why.
3. **The transport is the score's face**: its tempo slider spans the text's tempo `free()` and its swing slider the text's swing (`transportOf`); the play's `swing` is written into the text's free (`withSwing`). A text that offers no swing plays a swung play from its notes, where before its swing was silently lost.
4. **The empty score** is a bar in its meter with its tempo and swing free and nothing on it (`emptyScoreText`): what an instrument's or a processor's page plays on from decision 185's step 6.
5. **A click** on every beat of the bar's meter, its downbeat louder, from `drumkit`'s tick, mixed into the text's `&out` (`withClick`); a compound meter clicks dotted quarters. Off unless asked for: the transport's Click button, for the visit, on any score that plays from a text.

## What changes in sound

Nothing, where the import is exact: a seed MIDI score's player plays every note it has (`player.test.ts`); a part on a cells instrument now plays from the text, not from rendered notes.

## Next

- A part of drums turned off (on a device) plays the score from its notes: cells' `off` takes no collection (`gm_kit`).
- The text's other `free()`s on the transport, and the empty score under the instrument and processor pages: decision 185's step 6.
- Processors of events in the text, so a part through one stays live: step 6.
- The click kept on the play, and a submix per output (the owner's follow-up): with step 7's outputs.

## Rejected

- **The player kept as a rendition or a page**: made in milliseconds, it would only go stale beside its MIDI.
- **The import's own drum voices kept** (`&bd note=36 s=...`): no `from` line, so a part of drums could not be put on an instrument.
