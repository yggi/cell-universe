# The seed's processors and instruments in cells

Whether the seed's processors (decision 049), audio processors and instruments can be cells fragments (decision 003), read at cells v0.35.1 and run by `src/core/cells/expressible.test.ts`, which fails when a new tag closes a gap.
The owner asked, 2026-12-06: "check if we can express the processors purely as cells-files. if not report what is missing"; audio processors (a filter, a compressor) and instruments (a GM kit, bass, pad, lead) "ideally purely as cells-code".

## What cells expresses today

**An arpeggiator**, over a harmony written in cells: a line read through the chord in force, its indices past the chord climbing octaves (`&arp over=&harm step=16n 0 1 2 3 4 5` plays A3 C4 E4 A4 C5 E5 over Am).
Its order is its steps (up, down, up and down written out), its rate `step=`, its gate `legato=`, a random order `[0|1|2]` with `seed=`.

**Over an outside score**: the seed's chords imported by `cellsFromMidi` and read in force, held through their bars or short of them, a rest keeping the chord before it (`&arp over=&chords step=16n 0 1 2 3 4 5` plays A3 C4 E4 A4 C5 E5; yggi/cells#1052, v0.35.0).
Decision 058 runs a processor page written in cells over a score this way.

**A transposing step sequencer**, the same way: the root of the chord in force at the harmony's rate (`&root over=&harm step=&harm 0`) plus semitones a step (`&steps step=16n 0 0 12 0 3 ~ 7 0`), played as `(&root + &steps) * &bass`; a rest is `~`, an accent a level.

**A compressor** on a voice, a threshold and a ratio (`compressor=-30:4`, Strudel's form, with make-up gain; yggi/cells#1055, v0.35.0).

**Filters**: cells' seed has them as modules (`lowpass`, `lowpass24`, `highpass`, `bandpass`, decision 067 of cells), each `from (&cutoff, &res, &eg) &in`, acting on cells' own voices.

**Instruments**: cells' seed has the four asked for: `gm_kit` (General MIDI's 47 drums, each writing its `note=`), `bass`, `pad` and `lead`, each `from (&style)`; they are pages of the cells repository here already (decision 040).
A score of the library plays through them: cells reads the MIDI file (`cellsFromMidi`), its voice line is replaced by `&<line>Voice loop=C4 from bass` (the head's `loop=` is the copy's register, so the line plays as written), its drums by `from gm_kit`, and cells renders it (`pieceAudio`, as decision 039 renders a piece); [decision 052](decisions/052-cells-instruments-and-where-effects-go.md) builds on it.

## What cells v0.35.1 adds

**The engines' forms** (yggi/cells#1066 and #1068): `up(n)`, `down(n)`, `updown(n)`, `played(n)` and `pick(n)` over the chord in force, any size, `n` octaves; `gaps` rests where nothing is held; the import's `&held` keeps each stack in the order struck and `&heldLevel` its loudest velocity; `%&c` takes a rate from a reference; `hold` on a line bends what another starts; so each engine is a piece ([decision 066](decisions/066-the-event-engines-retire-into-cells.md)).

**A recording as a voice**: `s=sound(sha256:…)` names one, heard where the host hands cells its bytes; the library's recordings are handed in by their hash or their name wherever a cells text is rendered ([decision 071](decisions/071-the-librarys-recordings-handed-to-cells.md)).

## What is missing

1. **Live events.** A fragment plays its own lines; nothing transforms notes arriving live (`free()` holds a take, it doesn't process a stream). An arpeggiator between a device's keys and its synth is no cells fragment. yggi/cells#1053, and Cell studio's question.
2. **Where an effect on a recording is kept**: the library's recordings are voices of a piece since decision 071, so an effect is cells' over a recording's voice (`&f from lowpass(cutoff=.2) [&brk]`); a recording's recipe naming one is a change to the library's format, the owner's call (decision 052).
3. **A MIDI card sends no control change and no program change**, so a piece can play a device but not recall its patch ([questions.md](questions.md)).

## What follows here

- Every event processor runs in cells' worker: a page of `engine: cells` by its block, one of an engine by the piece written from its parameters (decision 066); the seed brings an arpeggio, a sequence and a pattern written in cells.
- Instruments needed nothing of cells: the seed has cells' kit, bass, pad, lead and keys as instrument pages, and a score is auditioned through each in the worker (decision 052), among the targets of every device online (decision 068).
- Audio effects on recordings are cells' over a recording's voice (decision 071); where a recipe keeps one waits on gap 2; a filter or compressor written here instead would be a second language of effects beside cells', which decision 003 rules out.
- Once they exist, the owner has placed them in four places (decision 052): a step in a recording's recipe, applied as a bounce, in a rendition for a device, and an insert node in a setup.
