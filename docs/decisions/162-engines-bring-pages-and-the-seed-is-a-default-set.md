# 162 · Engines bring pages, and the seed is a default set

**Date:** 2026-12-13 · **Status:** accepted, built (the owner, 2026-12-13, on #272's plan: "open a PR and go ahead"; on cells pieces: "ideally cells pieces should be pluggable and still play live … we can consider midi as a rendition from the primary cells version … transparently mix both engines for live playing one score"; on where the default instruments live: "In cell-universe only") · Builds on [049](049-the-seed-and-the-tools-on-it.md), [059](059-event-processors-written-in-cells.md), [069](069-a-score-performed-part-by-part.md), [133](133-a-setups-patch-chains-through-pages-of-cells.md), [151](151-a-devices-midi-its-controls-and-templates.md), [154](154-a-cells-score-performed-from-its-text-and-one-instrument-chooser.md) and [155](155-an-engine-a-device-has-or-this-computer-implements.md); takes the place of [140](140-the-seed-pieces-play-on-cells-own-instruments.md)'s copies

## Context

The seed (decision 049) was one block of pages added from the palette and gathered in a crate. Drivers already brought pages of their own (`Driver.brings`, decision 151), but engines did not.
`kind: processor` held five things: the event engines' pages, processors of cells over a score's `&in`, processors of cells over the keys held (`&held`), kept performances, and device and mixer presets. Six of the fifteen in the seed's Processors were performances, which are how a score plays and process nothing. The keys processor's page showed a false error, because it was read as a processor over a score.
The seed's six pieces of cells took 23 instruments of cells, copied as `cells’ zell_bass` and so on. Almost all of them were cells' seven base instruments with other knobs.
A score of cells played from its text (decision 154) only when every part was on an instrument of cells.

## Decision

- **A processor says what it plays over** (`processorInput`): a score through `&in`, or the keys held through `&held`. A keys processor's page offers the instruments of cells to play it on, and the chosen instrument's keys go through it.
- **A cells score is primary; its MIDI is a rendition**, cells' own MIDI out of the same text. Played live, its parts of cells play from the text, and a part on a device or this browser's synth is off in the text and played from the MIDI beside it, on one clock. While it plays, a part of cells put on another instrument of cells, or turned off or on again, is swapped in on its beat (`voicesLive`), never played again from the top. A part moved between cells and a device or this browser's synth is swapped in too: its part in the text turned off or on, and the MIDI side laid anew from the next note not yet sent (`Playing.reroute`), a part left where it was keeping what it was laid with.
- **A kept performance is its score's.** Its `source` is a `performs` relation that owns it: shown under its score in the tree, not listed among processors. Its page stays `kind: processor, engine: perform`, so the format does not change.
- **Engines bring pages as drivers do** (`EnginePackage.brings`, one `BroughtPage`). A driver that implements an engine brings its pages too, and a stack gathers every layer's (`MERGE`: union, each name once).
  - **cells** brings its instruments, its processors and its pieces.
  - **samples**, a new engine (this computer plays a recording as it is), brings the recordings.
  - **This computer's `auditions` layer** brings the MIDI scores.
  - The seed is what this computer brings, and no crate: each page's `source` names the seed's version and what brought it (`cell-universe seed 10, brought by the cells engine`).
- **Where they are offered**: on this computer's Manage › Device, as a line for each engine (the shared `Fold`), with Add for the missing pages at once and one Undo. The palette's "Add the seed" still adds them all, then opens that Manage. The Brings lines there are the "brought by" view.
- **The seed's instruments are a default set of twelve, named plainly**, here, not in cells:
  - Saw bass, Square lead, Soft pad and FM piano (its own);
  - Sample kit (its recorded drums; it was "Seed kit");
  - Drum kit, Acid bass, Stab and FX, copies of cells' `drumkit`, `acidbass`, `synthstab` and `synthfx` read at the pinned tag;
  - Sub bass, written here;
  - Kalimba and Marimba, struck: resonators of cells (`body=tine`, `body=bar`), which sound in cells' own render since v0.37.1, an exciter a semitone across each range; no knobs, since cells can't yet turn what a resonator is (yggi/cells#1185) (seed 11).
- **The seed keeps three pieces**: Zelluläre Aktivität, the ensemble and Bach's BWV 847. Each part is performed on the default for what its piece's instrument of cells plays (`DEFAULT_FOR`), or by range where it takes none. Cellular Brothers, Hypercell and 42 Wales, and the 23 copies, are no longer in the seed: cells' repository brings them ([decision 040](040-repositories.md)). A kit's drum missing from the kit it is moved to is taken by its General MIDI name (`kick` becomes `bd`, `&hat note=42` becomes `hh`), else lent by cells' kit. `SEED_VERSION` is 12 (the tape echo of [decision 180](180-audio-played-live-through-a-processor-of-cells.md)).

## Next

Both steps left here are built in [decision 166](166-a-part-goes-through-a-processor-and-every-processor-plays-over-held.md): every processor of cells plays over what is held, on a score, the keys and in a chain, and a performance's part may go through a processor.

## Why

- **One shape for what is brought**: a driver's template and an engine's instrument are added the same way, with the same Undo and the same refusal to write over a page of the person's.
- **Byte for byte first**: splitting the seed into brought pages changed none of its bytes (its vectors held), so the trim that followed is the only change a library sees.
- **The default set lives with the app**: its names and its knobs are this app's choice for a person starting out. cells keeps its own instruments for its own pieces, and its repository brings them.
- **Performances under their scores**: a person looks for how a score is played on the score, and Processors is left to what processes.
