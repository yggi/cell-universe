# 128 · An instrument of cells rendered into samples

**Date:** 2026-12-09 · **Status:** proposed (the owner, 2026-12-09: "'render samples' with a workflow for a note range, internal or external"; "note key is good"; "go ahead with 1, render samples for cells instruments") · Builds on [005](005-the-library-is-a-folder-of-pages.md), [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md), [122](122-an-instrument-is-played-from-its-page.md) and [125](125-an-instruments-keys-auto-play-its-audition.md)

## Context

An instrument of cells could be rendered to one recording, its audition played for up to 30 s, which is no sample a sampler or a pad can play.
A sample set is the instrument at a spread of notes, each a recording that knows its note, the way a device's multisample is made; cells renders a one-note piece as readily as a long one.

## Decision

1. **_Render samples_ on an instrument of cells' page** (`src/app/samples.svelte.ts`) asks for a spread in a dialog (`src/app/SamplesPick.svelte`): its lowest and highest notes, every how many semitones, how long each is held, its tail, its velocity; the notes it takes and their count and length shown as they change.
2. **It starts from the instrument's own `range=`** (cells' head, read in the worker with its panel), C2 to C6 where it names none, every third semitone, held 1 s with a 1 s tail at velocity 100 (`sampleSpread`); the highest note is always taken (`sampleKeys`).
3. **A spread is refused over 300 s** of notes and tails together (`SAMPLES_SECONDS`), about a minute's wait in the worker; one velocity layer, so at most 128 notes.
4. **Each note is a one-note piece rendered by cells** in its worker (`samplePerformance`, `performOf`), its knobs as turned on the page, its tail as asked.
5. **Each is kept as a recording** under `recordings/rendered/<instrument>/`, titled the instrument and the note (_Saw bass C2_), tagged `rendered` and `samples`, its `source` the instrument's page and its **`note`** the MIDI note it sounds (`samplePages`'s `pitch`), a key a later mapping onto pads or a sampler reads.
6. **They are gathered in a crate** named after the instrument (_Saw bass samples_), written with them as one change with an Undo, and the crate opened.
7. **_Render to a recording_ stays for fragments, pieces and kits**; an instrument's page offers _Render samples_ instead. A kit's drums one by one, and a device's voice sampled through an input (the "external" half), wait (cell-universe#202).

## Consequences

- An instrument of cells becomes recordings any sampler or device's pads can take, by the library's own means.
- `note` is a new key on a recording ([format](../format.md)), read as any key is; no format version, since a reader that doesn't know it keeps it.
- A sample set rendered again is another set beside the first, its pages' names freed with `-2`.
