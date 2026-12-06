# 052 · cells' instruments as seed pages, a score auditioned through them, and where effects go

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "build cells-instrument auditions now, with seed instruments from cells"; "cells instruments should always be offered, circuit tracks only if it is connected (because that's the only way it can render the instrument)"; on effects, accepted: "effects can go for all of them, step in a recipe, applied as a bounce, (renditions for a device, e.g. a circuits track pack auto-bounce) or as insert node in a setup. the current setup is the place to view and edit the whole routing, saved with the setup").

## Context

[cells-processors.md](../cells-processors.md) found that cells' library has the instruments asked for (`gm_kit`, `bass`, `pad`, `lead`, and `keys`), and that a score of the library plays through them with nothing re-implemented here.
The seed (decision 049) auditioned a sound only on a device's synth, by MIDI; a person with no device heard nothing.
Four gaps keep effects on recordings out of cells (yggi/cells#1052 to #1055); the owner was asked where an effect goes once it exists.

## Decision

1. **The seed has five instruments of cells**, `instruments/seed/`: `kind: instrument`, `engine: cells`, tagged `audition` and their role, each a cells piece whose block is a seed score played through it (the bassline through `bass`, the breakbeat through `gm_kit`, the chords through `pad`, the melody through `lead`, the broken chords through `keys`), written by cells (`writePiece`); `SEED_VERSION` is 2.
2. **A score through an instrument of cells** (`src/core/cells/through.ts`): cells reads the MIDI file (`cellsFromMidi`); each voice line it writes is replaced by the instrument's `from` line written by cells (`fromLine`) with the head `loop=C4`, the register the import writes melodies from, so a bass plays the line as written; its drum members by one `from gm_kit` line.
   The instrument is the first `from` line of the page's text, as cells reads it (`references`).
3. **Where an audition plays is declared by providers** (`auditionTargets` on a provider, decision 034): cells offers every instrument of cells in the library, always, rendered in cells' worker (`throughOf`) and played as a WAV; the Circuit Tracks' driver offers its two synths only while a Circuit Tracks is online, since only the device renders its patch.
   Every Audition block (decision 049) lists them all, the device's first.
4. **Where an audition is**: a cells instrument's page, the library's auditions with that instrument chosen (a page tagged `drums` offers the drum scores instead); a MIDI score's or an event processor's page, itself, through a kit for a drum score and the first other target else; a Circuit Tracks' page and a patch's, while it is online, with its synth chosen.
   The octave leaves channel 10 alone.
5. **Effects go in four places**, each the same effect once it exists in cells (gaps 3 and 4): a step in a recording's recipe (decision 019), applied as a bounce (decision 029), in a rendition for a device (decision 010; a Circuit Tracks pack's samples bounced through it as the pack is built), and an insert node in a setup (decision 048).
   **The current setup is where the whole routing is viewed and edited**, and an insert is saved with the setup.

## Why

- **Cells means what cells says** (decision 003): the instruments are cells' own fragments, read and written by cells; the only text made here is the swap of a voice line for a `from` line, a shape a test holds against every seed score.
- **The head's `loop=` overrides the instrument's register** (checked at v0.34.0: `&v loop=C4 from bass` plays semitones from C4 as written, where `from bass` alone plays them two octaves down), so no pitch is moved here.
- **A browser is an instrument too**: an audition needs no device, and a cells page that plays something on its own is heard and rendered by what decision 039 already built.
- **Effects in every place a sound is changed** keep one effect for all: a recipe step undone, a bounce kept, a device's rendition made, a live route through a setup.

## Why not the others

- **A sampler voice or synth written here**: a second engine beside cells', which decision 003 rules out.
- **The instrument named in a key of its own (`instrument: bass`)**: cells already says it in the page's `from` line, and a key would need keeping in step with it.
- **Drum scores tagged `audition`**: they'd be offered to a device's synths, where a drum part is noise.
- **A Circuit Tracks' synths offered while it is away**: nothing would sound; a page of the device remembers its patch, but only the device plays it.
- **Effects only as a setup's inserts**: a recording would need a setup to be changed, and a pack built away from its devices would lose them.

## Consequences

- `npx vitest run src/core/cells/through.test.ts`: every melodic seed score through `bass`, `pad`, `lead` and `keys`, and every drum score through `gm_kit`, plays the score's keys.
- `node tools/seed/e2e.mjs` (2026-12-06: passes): the bassline's page offers cells' instruments and no synth before a Circuit Tracks is connected, and is heard through cells' bass; cells' bass and kit pages audition the bassline and the breakbeat, a buffer of sound started; the Circuit Tracks' audition offers its synths and cells' instruments.
- A library with seed 1 gains the instruments by adding the seed again; nothing it has is rewritten.
- The import's shape (`&<line>Voice s=… loop=C4 …`, `&<drum> note=<n> …`) is cells' at v0.34.0; a tag that changes it fails the test, and the swap moves with it.
- The four places for effects wait for cells' gaps 3 and 4 (yggi/cells#1054, #1055); the setup's node graph (decision 048) is where an insert is drawn.
