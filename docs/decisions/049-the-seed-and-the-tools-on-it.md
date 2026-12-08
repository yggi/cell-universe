# 049 · The seed: recordings, scores and processors made here, and the tools built on them

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "we should bring a bunch of seed items to the library, as a fixture set for tests, environment for immediate exploration for the user, foundation for a few basic tools (probably as seed processors)"; "circuit tracks patch editor (and other places) can then get nice helpers ('audition with baseline/arpeggio/melody/chords'), completely built from the seeds within the declarative layout architecture").

## Context

A new library is empty: nothing to hear, to compose a pack from, or to audition a patch with, until the person imports something.
The tests built their fixtures by hand, one per test, and no recording of known sound was shared between them.
Decision 012 named the processor (an arpeggiator, a sequencer) but no engine here ran one; decision 003 gives cells' arpeggiators to cells, as plugin-fragments, and cells' MIDI card sends no control change (questions.md), so a processor that plays a device's synth today is no cells fragment.
Samples found on the web are licensed one by one, and a library that syncs and is shared should carry nothing whose terms need reading.

## Decision

**The seed is made by code, not kept as files** (`src/core/seed/`): each recording synthesised by plain arithmetic, each score written as notes, each processor a page; `seedFiles` gives every file, the same bytes on every machine, so the repository carries no audio and the seed is the project's own (CC0).
Only `+ - * /`, `Math.floor`, `Math.abs`, `Math.round` and bit operations make a sample, each exact in IEEE 754; a sine is a refined parabola, a key's frequency a table of ratios, a decay a factor a sample, so no engine's last bits change a hash.
`fixtures/vectors/seed.json` names every file by its hash (`npm run vectors` writes it, a test fails when stale); a change to a file is a new `SEED_VERSION`, which the writer refuses to skip.

**What it holds:** nine drums (kick, snare, closed and open hats, clap, two toms, rim, cowbell); two each of leads, pads, basses and effects (three), each pitched one at the key its title names; eleven MIDI scores in A minor at 120 BPM over one progression (Am F C G), so any two play together: two melodies, two basslines, three drum patterns on General MIDI's keys, two arpeggios, two of chords; five event processors; a crate of them all.

**Each is an ordinary page** under the folders people use (`recordings/seed/drums/`, `scores/seed/`, `processors/seed/`, `crates/seed.md`), its `source` the words `cell-universe seed 1`, so a page of the seed is known as one and a later seed can tell what it would change.
**Adding the seed** (the palette's "Add the seed", in the heads of the overview, recordings, scores and processors) writes what the library lacks, by page: a page kept is kept with its file, nothing of the person's overwritten; they are then the person's, to edit, tag or delete.

**Two event engines of the app's own** (`src/core/events/processors.ts`), each named by a processor page's `engine` with `stream: events`, its parameters in the page's `parameters` map over the engine's defaults, which are declared as data (a name, a default, choices or a range) for a control surface later:

- `arpeggiator`: the notes held at each step, one at a time: up, down, up and down, as played, or a seeded random order; a rate (`1/16`, `1/8t`), octaves, gate, velocity; a new chord starts the order again.
- `step-sequencer`: a transposing step sequencer: a pattern of steps, each semitones over the lowest note held or `null` a rest; rate, octave, gate, accents (by step from 1), velocity, latch.

Each takes a MIDI file's notes and gives notes on its clock, so its result is drawn, played and saved as any score: a processor's page runs a score of the library through it ("Over", the chords by default) and saves the result as a score, its `source` the processor.

**An audition is a page tagged `audition`**: a score plays as it is, an event processor plays over the first audition score tagged `chords`.
The seed tags five (Bassline, Chords, Melody, Arpeggio, Sequence); a person's page joins by its tag, so the helpers are built from the library and declared, not coded per device.
One view draws them (`src/app/Audition.svelte`), given where it plays: a device's output and a channel, or this browser.
The Circuit Tracks' driver places it under the patch editor on its device page, and on a patch's page while a Circuit Tracks is plugged in, on the synth chosen, an octave up or down; it sends notes and their note offs, and All Notes Off on Stop, as a remote control plays (decisions 020 and 022: nothing stored, nothing asked).

**The word:** cell-universe's seed means what cells' seed means, a library's built-in items to start from (cells' `fragments/`, decision 008); the two are named by their owner where both are meant.

## Why

- **Code, not files:** about 1.2 MB of WAVs would sit in every clone and every change would be a binary diff; made by code, a changed drum is a reviewed line and a hash in a JSON file, and tests read the same seed with no fixture to keep.
- **Exact arithmetic:** a hash that differs between Chrome and Node would make every seed page a duplicate of itself, and the vectors would fail on a machine that did nothing wrong.
- **Pages, not a remote repository:** the seed's recordings need their files where the app reads files (the editor, peaks, renditions, packs), which a remote repository of text (decision 040) doesn't give; as pages they are the person's at once, mirrored and composed like any other.
- **Engines of the app's own, beside cells':** an arpeggiator that plays a Circuit Tracks' synth needs notes out of the app now; a cells arpeggiator stays a cells fragment (decision 003), and the two meet when cells' renderer drives a device.
- **A tag, not a key:** `audition` asks nothing new of the format and lets a person's own bassline replace the seed's; a key naming what a processor plays over would be a relation the format doesn't yet need.

## Consequences

- The format names the `arpeggiator` and `step-sequencer` engines and a processor's `parameters` (format.md); a key a reader keeps without reading, so the format's version is unchanged.
- `node tools/seed/e2e.mjs` adds the seed, runs the arpeggiator, saves its result and auditions a fake Circuit Tracks' Synth 2; the fake is shared with the Circuit Tracks' e2e, now its driver's model on `tools/fakes/devices.mjs` (decision 112).
- Next: a drum audition on a drum track (the Circuit Tracks' drums by their notes), the event engines' parameters edited on the page as a control surface, a processor played live between a device's keys and its synth, the seed's kit as a Circuit Tracks pack.
- The word _seed_ and the engines' names belong in the hub's glossary beside cells' seed, the owner's to propose.
