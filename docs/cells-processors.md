# The seed's processors and instruments in cells

Whether the seed's processors (decision 049), audio processors and instruments can be cells fragments (decision 003), read at cells v0.34.0 and run by `src/core/cells/expressible.test.ts`, which fails when a new tag closes a gap.
The owner asked, 2026-12-06: "check if we can express the processors purely as cells-files. if not report what is missing"; audio processors (a filter, a compressor) and instruments (a GM kit, bass, pad, lead) "ideally purely as cells-code".

## What cells expresses today

**An arpeggiator**, over a harmony written in cells: a line read through the chord in force, its indices past the chord climbing octaves (`&arp over=&harm step=16n 0 1 2 3 4 5` plays A3 C4 E4 A4 C5 E5 over Am).
Its order is its steps (up, down, up and down written out), its rate `step=`, its gate `legato=`, a random order `[0|1|2]` with `seed=`.

**Over an outside score**: the seed's chords, held through their bars, imported by `cellsFromMidi` and read in force (`&arp over=&chords step=16n 0 1 2 3 4 5` plays A3 C4 E4 A4 C5 E5).

**A transposing step sequencer**, the same way: the root of the chord in force at the harmony's rate (`&root over=&harm step=&harm 0`) plus semitones a step (`&steps step=16n 0 0 12 0 3 ~ 7 0`), played as `(&root + &steps) * &bass`; a rest is `~`, an accent a level.

**Filters**: cells' seed has them as modules (`lowpass`, `lowpass24`, `highpass`, `bandpass`, decision 067 of cells), each `from (&cutoff, &res, &eg) &in`, acting on cells' own voices.

**Instruments**: cells' seed has the four asked for: `gm_kit` (General MIDI's 47 drums, each writing its `note=`), `bass`, `pad` and `lead`, each `from (&style)`; they are pages of the cells repository here already (decision 040).
A score of the library plays through them: cells reads the MIDI file (`cellsFromMidi`), its voice line is replaced by `&<line>Voice loop=C4 from bass` (the head's `loop=` is the copy's register, so the line plays as written), its drums by `from gm_kit`, and cells renders it (`pieceAudio`, as decision 039 renders a piece); [decision 052](decisions/052-cells-instruments-and-where-effects-go.md) builds on it.

## What is missing

1. **Chords held short of their step, as a harmony.** Chords held through their bars are imported as a harmony (`&chords step=4n [-3,0,4]@4 [-7,-3,0]@4 …`), and `over=` reads the chord in force: the arpeggiator runs over the seed's chords. Chords that stop short (stabs, a staccato part) are imported with rests (`[-3,0,4]@15 ~ …`), and a braid of stacks with a rest in it reads as a plain table, so index 3 is the next chord's root (F3), not the octave (A4). yggi/cells#1052; its fix keeps the chord struck before a rest in force.
2. **Live events.** A fragment plays its own lines; nothing transforms notes arriving live (`free()` holds a take, it doesn't process a stream). An arpeggiator between a device's keys and its synth is no cells fragment. yggi/cells#1053, and Cell studio's question.
3. **A recording as input.** A voice is a built-in wave (`s=` sine to brown; `s=kick.wav` is "Unknown sound"), and a tape records only the piece's own mix, so cells' filters can't filter a recording of the library. Missing: a sample voice, a recording handed in by the host (a buffer, by name or hash), or an input to a piece. yggi/cells#1054; with it, an effect is a module fragment over `&in`, and the sample editor's recipe could name one.
4. **A compressor.** cells has no dynamics: `compressor=` is "Unknown attribute" (Strudel's superdough has one), and there is no envelope follower to build one from. yggi/cells#1055.
5. **Small, for the import**: velocities are dropped, each line at one level, so an arpeggiator keeps no held note's velocity (noted on yggi/cells#1052; cells#36 is closed but `midiimport.ts` keeps none on main); melodies come on a triangle at C4, which `loop=C4` before `from` answers.

## What follows here

- The seed's two event engines stay this app's (`src/core/events/`) until gap 1 closes; then each is a fragment (`&arp from &harm`), and the score an audition plays is imported and handed to it, cells computing.
- Instruments needed nothing of cells: the seed has cells' kit, bass, pad, lead and keys as instrument pages, and a score is auditioned through each in the worker (decision 052).
- Audio effects on recordings wait for gaps 3 and 4; a filter or compressor written here instead would be a second language of effects beside cells', which decision 003 rules out.
- Once they exist, the owner has placed them in four places (decision 052): a step in a recording's recipe, applied as a bounce, in a rendition for a device (a Circuit Tracks pack's samples bounced through one as it is built), and an insert node in a setup; the current setup is where the whole routing is viewed and edited, saved with the setup.
