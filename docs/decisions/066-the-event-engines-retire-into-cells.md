# 066 · The event engines retire into cells

**Date:** 2026-12-07 · **Status:** accepted (the owner, 2026-12-06: "built in engines can retire if cells replacements are (at least) feature-equivalent"; cells v0.35.1 released and tagged by the owner, 2026-12-07).

## Context

Decision 059 let a processor of events be written in cells, beside the two engines written here (`arpeggiator`, `step-sequencer`), and said the engines retire once cells' replacements are at least feature-equivalent.
Six behaviours had no cells form at v0.35.0, asked as yggi/cells#1066 and #1068; cells v0.35.1 closes them: the figures `up(n)`, `down(n)`, `updown(n)`, `played(n)` and `pick(n)` over the chord in force, `gaps` resting where nothing is held, `&held` stacks in the order struck, `&heldLevel` the loudest velocity, `%&c` a rate a reference may give, `hold` bending notes on a line, and `s=sound(sha256:…)`.

## Decision

1. **An engine is a cells piece written from its parameters** (`EventEngine.piece` in `src/core/events/processors.ts`): the arpeggiator `&arp over=&in gaps step=<rate> legato=<gate> <mode>(<octaves>)`, a random order `pick(n)` with `seed=`; the step sequencer `&root over=&in hold step=&in 0` plus `&steps` and `&accent`, latched without `gaps`.
2. **Every event processor runs in cells' worker** (`processed` in `src/app/auditions.svelte.ts`): a page of `engine: cells` by its block, a page of an engine by its piece; the engines' own code is kept only in `src/core/events/retired.ts`, for the tests that compare the two.
3. **A page of an engine is still read** (`engine: arpeggiator` and its parameters), so nothing in a library changes; "Write it in cells" on its page writes a page of `engine: cells` beside it, its source the page (`cellsProcessorPage`).
4. **The import's names are `&in` and `&inLevel`** (`src/core/cells/events.ts`): cells' `&held` and `&heldLevel`, renamed to the stand-in a piece is written over.
5. **The seed's pattern is written in cells too** (`pattern-in-cells`, `step=16n%&in`), `SEED_VERSION` 4.

## Why

- **One language of events**: a processor is read, edited and played as cells, so what an engine did is a text a person can change, and nothing here re-implements cells (decision 003).
- **Checked, not assumed**: each seed processor over each seed score plays the same notes at the same ticks as the engine did, and each old unit case as well (`processors.test.ts`, `retired.test.ts`), but where a list says why not.

## What plays otherwise, and why it is kept

- **A random order** is cells' `pick` from its seed, the same each time, not the engine's xorshift.
- **A velocity** is the stack's loudest (`&inLevel`), not each note's own.
- **The import's grid** (a 32nd triplet or a sixteenth) hears a note struck a little after another as struck with it, and a gap shorter than a step as none: `arpeggiator-up-down-triplets × arpeggio-up`, and the unit case of a note 10 ticks late.
- **The step sequencer's root** is the first tone struck, the engine's the lowest; the seed's chords are struck lowest first, so they agree.
- **A latch before the first chord** plays the last chord, round the lap; the engine played nothing (`step-sequencer-pulse × chords-stabs`).

## Consequences

- `src/core/cells/expressible.test.ts` asserts what cells expresses since v0.35.1, where it asserted what it lacked.
- `docs/cells-processors.md` says so; audio effects on recordings wait on `s=sound` in a host's hands (decision 052).
