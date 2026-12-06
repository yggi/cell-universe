# 058 · Event processors written in cells

**Date:** 2026-12-06 · **Status:** proposed, built (the owner, 2026-12-06: "cells has released a new version, check what has landed, move the pin and go for the harvest in universe"); the seed's two engines kept beside it.

## Context

The seed's arpeggiator and step sequencer are this app's engines (decision 049), kept so because cells read chords held short of their bar as a line with rests, not a harmony ([cells-processors.md](../cells-processors.md), gap 1).
cells v0.35.0 keeps the chord struck before a rest in force (yggi/cells#1052), so a score of the library imported by `cellsFromMidi` is a harmony `over=` reads, held or short, and an arpeggiator or a step sequencer is a few lines of cells.
Decision 003 says cells means what cells says: nothing here re-parses or re-implements the language.

## Decision

1. **A processor page of `engine: cells` and `stream: events`** holds a ` ```cells ` piece that plays on its own over a stand-in score, `&in`, and its `&out` is what it plays: `&in step=1m [-3,0,4] [-7,-3,0] …`, `&arp over=&in step=16n 0 1 2 3 4 5`, `&out map=sample [&arp * &lead * .3]`.
   It is a cells page as any other, checked as it is typed and heard on its own (decision 041).
2. **Run over a score**, the score is read by cells' import, its first line of notes renamed `&in`, its voices, drums and card left out, and the piece's own `&in` and `&bar` give way to the score's (kept as comments, so a mistake is said on the piece's own line); cells' MIDI out of the result is the score that comes out, rescaled to the score's ticks and cut at its end (`src/core/cells/events.ts`).
3. **In cells' worker**, as rendering is (decision 039): the app sends the score's bytes and the page's text, the worker answers with the notes; a processor's page and an audition run one the same way as an engine's.
4. **The seed brings two**, `Arpeggio, in cells` and `Sequence, in cells`, beside the engines' five, not auditions; the engines stay until a person's library has no page naming them, which nothing here decides yet.

## Why

- **A piece of its own** is what cells already checks, hears and edits; a block that only made sense spliced into another would be a page cells calls broken.
- **The score's `&in` in place of the stand-in** keeps the splice to one name, the import's shape held by a test at the pinned tag (as `through.ts` holds it, decision 052).
- **The worker**, since compiling a piece over a long score is cells' work and may take a frame.

## Why not the others

- **Retiring the engines now**: a person's pages name `arpeggiator` and `step-sequencer` with their parameters; a migration of them is a change to the format's meaning, not asked for.
- **Writing the processor as a fragment with `&in` as its input head** (`&arp from (&harm)`): cells' fragments take cells' cells, and a score is a piece's lines, not a cell handed in; the piece is the shape cells reads today.
