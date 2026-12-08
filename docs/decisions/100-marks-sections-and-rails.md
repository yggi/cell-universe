# 100 · Marks, sections and two rails: trim, chop and hull as one gesture each

**Date:** 2026-12-08 · **Status:** proposed (the owner, 2026-12-08: "rework the recorder and recording editor, chopping and trimming and envs. drop the deadband mechanism. use vertical mark for chopping and trimming and horizontal mark for env. each mark has an 'x' button to remove it. sections between two vertical marks can be turned on or off at a toggle-strip below the chart, each on-section creating a slice. vertical marks can be dragged in from the side. first from each side is a trim, disabling the section towards the ends, further as chop markers, splitting a section in two, keeping the state. chop markers can also be a click on the time-axis, which also holds the drag handle. control points for the horizontal markers/hull can be created by a click on the level rail above the graph, its smart: fade in/out near the ends of a slice (with an automatic second control point on the end at level 0), a duck in between (control points at both ends at max level) … the cut tool (scissors) is either broken or I do not understand it. do more with less") · Supersedes [082](082-the-editor-held-in-view-its-cuts-named-by-sound.md)'s cuts and dead bands and [084](084-a-hull-a-mix-and-names-suggested.md)'s gain mode; the format unchanged; its hull's points and its marks' lines amended by [104](104-one-hull-of-locked-edges-and-points.md)

## Context

The editor had four ways to say where a recording is cut: the trim's grips and cell-ui's `Region`, cuts placed by C, a double click, Cut or Place and a tap, a cut's foot widened into a dead band, and the recorder's own chop on each take's row with cell-ui's `Markers`.
Cut (the scissors) placed a cut mid-view or at the playhead with nothing on the picture to say where, so it read as broken; Place and Gain were modes that took the picture's pointer from panning.
A dead band was a second kind of thing between two slices, with its own grips, its own drag and its own words.

## Decision

1. **Vertical marks cut the take into sections, each on (a slice) or off (dead)** (`src/core/library/sections.ts`: marks in frames, a state and a fade in and out per section).
   A mark dragged in from either end of the time rail onto that end's section while it is on is a trim, the part towards the end turned off; any other mark is a chop, splitting the section it lands in, both halves keeping its state.
   A mark taken off merges its two sections, on if either was; moved, it stays a frame clear of its neighbours.
2. **The stack is the editor**: the level rail; the waveform, panned and zoomed; the time rail, its seconds, each mark's handle dragged and its ×, a tap chopping there; the picture under it when it shares the time (spectrogram, scalogram, the two sides); the strip of sections, a tap turning one on or off; the slices' cards, in a room of fixed height so a first chop never moves the rails under the finger.
   A picture that does not share the time (spectrum, harmonograph) goes under the strip.
3. **The hull is shaped from the level rail** (`hullTap`): a tap in the first quarter of a slice fades it in from silence at its start to full where tapped, in its last quarter fades it out, between ducks it 12 dB with a point at each end of the slice at the hull's level, or, where the slice has points already, adds one on the hull to drag.
   Each point is on the rail with its ×; on the waveform a fade's knee is dragged along the time and an envelope point anywhere, its level by its height.
4. **The sections make the recipe**: one on, its trim and its own fades are the edit's (`editedRecipe`); more on, each is a slice of its own with its own fades (`sliceRecipes`), the gain envelope kept whole in the recording's time.
5. **Fewer tools**: Fit and Zoom, a Chop menu (at hits, equal slices, snap to zero, silence dead, clear, each slice normalised, de-clicked, named by sound, and the ready-made ways in one), Marks, Channels; Place, Cut, Gain, the Slices tab and the workflow menu gone; C a mark at the playhead or mid-view, X the section at the playhead or the slice chosen on or off.
6. **One place chops**: a take's row in the recorder has Edit, opening the editor with a direct take's slices as its marks, instead of a chop of its own.

## Why

- **One kind of mark and one kind of span**: a trim is a chop whose outer part is off, a dead band a section turned off; the person learns one gesture and one toggle.
- **The rails take the pointer, the pictures keep it**: a tap on a rail never pans and a drag on a picture always does, so no mode decides what a tap means.
- **A smart first point is what a person wants most of the time**: a fade at an end and a duck in the middle; the rail's ×, the drag and the Edit tab's fields correct it.
- **Fades per slice**: a chop of hits wants each one faded, not the whole take's first and last.

## Why not the others

- **Keeping dead bands beside sections**: two ways to leave sound out, and the band's foot grip was found by nobody.
- **Points placed on the waveform itself**: a tap there pans and zooms, and a gain mode to switch was the clutter this removes.
- **Marks dragged on the picture's lines**: they would fight the pan; the rail holds the handle, the line only shows where it is.
- **Envelope points for the fades**: a fade in the envelope's dB from −120 sounds late and steep; the recipe's `fadeIn` and `fadeOut` already fade by amplitude on a chosen curve.

## Consequences

- The format is unchanged: a slice's recipe is a recipe, its fades `fadeIn` and `fadeOut`, a duck the `envelope`.
- `src/core/library/sections.test.ts` holds the trim, the chop, the merge, the fades, a recipe read and made, the slices and the level rail's taps; `slices` and `cutSpans` gone from `editing.ts`.
- `node tools/editor/e2e.mjs` drags a mark in to trim, taps the time rail twice for three slices, turns one dead on the strip and back, takes a mark off by its ×, fades and ducks from the level rail, and chops by its titles; `tools/record/e2e.mjs` and `tools/sampler/e2e.mjs` follow the take's Edit and the rails.
- `CutLayer`, `ShapeLayer` and `TrimGrips` gone; `TimeRail`, `LevelRail`, `SectionLayer`, `SectionStrip` and `HullLayer` in `src/app/editor/`, all to move to cell-ui's edit layers once settled.
