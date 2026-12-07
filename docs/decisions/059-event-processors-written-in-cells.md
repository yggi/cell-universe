# 059 · Event processors written in cells

**Date:** 2026-12-06 · **Status:** accepted (the owner, 2026-12-06: "go for the harvest in universe"; and "built in engines can retire if cells replacements are (at least) feature-equivalent").

## Context

The seed's arpeggiator and step sequencer are this app's engines (decision 049), kept so because cells read chords held short of their bar as a line with rests, not a harmony ([cells-processors.md](../cells-processors.md), gap 1).
cells v0.35.0 keeps the chord struck before a rest in force (yggi/cells#1052), so a score of the library imported by `cellsFromMidi` is a harmony `over=` reads, held or short, and an arpeggiator or a step sequencer is a few lines of cells.
Decision 003 says cells means what cells says: nothing here re-parses or re-implements the language.

## Decision

1. **A processor page of `engine: cells` and `stream: events`** holds a ` ```cells ` piece that plays on its own over a stand-in score, `&in`, and its `&out` is what it plays: `&in step=1m [-3,0,4] [-7,-3,0] …`, `&arp over=&in step=16n 0 1 2 3 4 5`, `&out map=sample [&arp * &lead * .3]`.
   It is a cells page as any other, checked as it is typed and heard on its own (decision 041).
2. **Run over a score**, the score is read by cells' import, its first line of notes renamed `&in`, its voices, drums and card left out, and the piece's own `&in` and `&bar` give way to the score's (kept as comments, so a mistake is said on the piece's own line); cells' MIDI out of the result is the score that comes out, rescaled to the score's ticks and cut at its end (`src/core/cells/events.ts`).
3. **In cells' worker**, as rendering is (decision 039): the app sends the score's bytes and the page's text, the worker answers with the notes; a processor's page and an audition run one the same way as an engine's.
4. **The seed brings two**, `Arpeggio, in cells` and `Sequence, in cells`, beside the engines' five, not auditions.
5. **The built-in engines retire once cells' replacements are at least feature-equivalent** (the owner); not yet at v0.35.0, checked by `src/core/cells/expressible.test.ts`:

   | The engines'                                                                   | In cells at v0.35.0                                                                                |
   | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
   | up, down, up and down                                                          | the steps written out (`0 1 2 3 2 1`)                                                              |
   | a seeded random order                                                          | `[0\|1\|2]` with `seed=`                                                                           |
   | rates, triplets among them                                                     | `step=16n`, `step=8t`                                                                              |
   | octaves                                                                        | indices past the chord climb octaves                                                               |
   | gate                                                                           | `legato=`                                                                                          |
   | a fixed velocity, accents                                                      | a gain, a `map=amp` line                                                                           |
   | a step sequencer's steps, rests, octave                                        | `(&root + &steps)`, `~`, the voice's `loop=`                                                       |
   | latched: playing on where nothing is held                                      | the chord before a rest in force (#1052)                                                           |
   | **a new chord starts the order again**                                         | missing: an order restarts on a fixed lap (`step=16n%1m`), not on `&in`                            |
   | **as played**, the order the notes were struck                                 | missing: the import writes a chord as a stack                                                      |
   | **the held note's velocity**                                                   | missing: the import drops velocities                                                               |
   | **not latched: silent where nothing is held**                                  | missing: `over=` holds the chord in force over a rest                                              |
   | **octaves over any chord: up two octaves of three notes or of four**           | missing: an order is written as indices, `0…5` two octaves of a triad, one and a half of a seventh |
   | **the notes held now, from every line: a strummed chord, a bass under chords** | missing: the import writes each a line of its own, and `over=` reads one                           |

   Asked of cells as one issue, yggi/cells#1066; when a tag closes them the test fails, the seed's engine pages become cells pages and a person's pages naming an engine are read as the cells piece it is, a change to the format's meaning that gets its own decision.

## Why

- **A piece of its own** is what cells already checks, hears and edits; a block that only made sense spliced into another would be a page cells calls broken.
- **The score's `&in` in place of the stand-in** keeps the splice to one name, the import's shape held by a test at the pinned tag (as `through.ts` holds it, decision 052).
- **The worker**, since compiling a piece over a long score is cells' work and may take a frame.

## Why not the others

- **Retiring the engines now**: six of their behaviours have no cells form yet, so a person's page naming one would play differently.
- **Writing the processor as a fragment with `&in` as its input head** (`&arp from (&harm)`): cells' fragments take cells' cells, and a score is a piece's lines, not a cell handed in; the piece is the shape cells reads today.
