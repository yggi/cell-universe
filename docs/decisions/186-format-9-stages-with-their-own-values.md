# 186 · Format 9: stages with their own values

**Date:** 2026-12-19 · **Status:** accepted, built as decision 185's step 5 (the owner, 2026-12-19: "go ahead with step 5"; "the transports tempo and swing are the scores free(). the score 'owns' the transport, the transport is the face of the score. there might also be a global event processor chain after the score, before it is split into parts: transpose would be a processor there (all parts) or in a parts event-processor chain (just this part), same _transpose_ event-processor, not hardwired anywhere"; on the reading below: "for multiple scores, as suggested. transpose as suggested", and "we should use cells for everything") · Builds on [183](183-one-event-processor-contract-chains-of-three.md), [184](184-parts-chains-and-the-mix.md) and [185](185-one-stage-for-every-page-that-plays.md)

## Context

Decision 185's stage draws a play as written in format 8 (decision 184), and named five additions the format lacked: a part with several inputs, an audio part, a layer's level, a play's main chain and its outputs.
Two more came from the owner while it was built: a play has a chain of its own after the score, before it is split into parts, and the transposition is a processor like any other, in that chain or a part's, never a key of its own.
A processor's settings lived on its page (`parameters`), so a page used twice played the same twice: a transposition of +12 on one part and −5 on another needed two pages, and so did an arpeggiator per part.

## Decision

1. **A stage is set where it is used.** Each of a chain's `events` and `audio`, a mix's `main` and a play's own `events` is a link, as in version 8, or a map: `page` (that link) or `engine` (an engine of this computer's by its id, no page), and `values`, its parameters set here, over its page's `parameters` and its engine's defaults. An instrument's `knobs` already worked so; a stage now does too.
2. **The transposition is a stage**, `engine: transpose`, with `semitones` and `drums` (`keep` by default: a part of drums left on its keys, as the play's and a voice's transposition did; `move`). A play's `transpose` and an instrument's are version 8's; version 9 writes neither.
3. **A play has a chain of its own**, `events`, up to 3 stages, after the score and before it is split: each part's notes go through it, then through the part's own chain. It runs on each part apart, so parts stay apart, as a layer already takes its outer chain's events; a processor that hears every part at once (a split by range) is a later decision.
4. **A stage is told whether its part is drums**: the transposition keeps them by its `drums`, and the runner passes a part of drums by where a stage says so.
5. **The five additions**, each optional: a part with both `part` and `from` (a controller played into a score's part); an audio part, `audio:` a `recording`, this computer's `input` or another part `after` its chain, its chain audio stages alone; a layer's `level`; a play's `main` (the setup's key, now a play's too); a play's `outputs`, `computer` or links to devices. Read and written now; played from decision 185's step 7.
6. **The score owns the transport**: its `tempo` and `swing` are the score's face, the values its transport sets, a device's clock that leads driving them as a learned control drives a knob. Play, pause, loop and where it plays are the play's, not the score's. Of several scores (an accompaniment's), the first is the transport's and the others follow its tempo.
7. **Version 9**, since version 8 would pass a stage written as a map by and play without its values: `migrateLibrary` writes a play's `transpose` as the first of its own events and an instrument's as the last of its chain's, where the chain has room (an instrument's stays where it has 3, still read).

## Built

- `src/core/format/play.ts`: `stagesOf`, `stageYaml`, `engineStage`, `engineOfStage`, values beside each list (`eventValues`, `audioValues`, `mainValues`), a layer's `level`, `audioInOf`, `outputsOf`, a part of `part` and `from` or of `audio`; `pageV9` and `chainV9`, the migration, `toVersion9` in `library.ts`; `FORMAT` `cell-universe/9`.
- `src/core/events/processors.ts`: `TRANSPOSE` (run here, note for note) and `keepsDrums`; `parametersOf` takes a stage's values over its page's.
- `src/core/perform/performance.ts`: a play's first stage, a plain transposition, its `transpose`, the rest its `events`; a chain's last its voicing's; written back as stages. The runner's live transposition (Now, Next, Once, decision 160) stays on those two numbers until any stage's change is timed so (below).
- `src/core/perform/rig.ts` and `src/app/perform.svelte.ts`: a lane runs the play's own stages, then the part's, each with its values, an engine's by its id (`processedBy`); the play's transposition first, a voice's last.
- `src/app/stage/Stage.svelte`: a row for every part where the play has events of its own; an engine's stage named by its engine's label.

## Next

- **Cells for every score** (the owner, 2026-12-19): a MIDI score played by a cells player that gives its tempo, its swing and its parts as `free()`s, the transport its face; an empty score an empty cells score with `&bar`, `&tempo` and `&meter`; a click track that fits its meter. This replaces the two keys of point 6 with the score's own face, a step of its own before decision 185's step 6.
- A stage's face on its lane (step 6): its values turned there and kept on the play, not its page.
- When a stage's change lands (Now, Next, Once) for any stage, the transposition's modes generalised.
- A submix per output (the owner's follow-up), with step 7's outputs.

## Rejected

- **A `transpose` key on the play and the part, kept beside a processor**: two ways to say one thing; the owner asked for none hardwired.
- **The play's chain over every part's notes at once**: it would merge parts a part's own chain then can't tell apart; parts kept apart, as layers already are.
- **A stage's values on a copy of its page**: a page per use fills the library with near twins and loses which use is which.
