# 104 · One hull of locked edges and points, drawn on the waveform it shapes

**Date:** 2026-12-08 · **Status:** proposed (the owner, 2026-12-08: "use the same control points for duck and fade at the ends. they are locked to the end or chop marker, can only be moved vertically. for fades the end markers are instantiated at 0, in-between at 100%. they are also re-used when the overall gain is changed with a slider or field value. they disappear/are hidden when they are at 100% and their neighbour is also at 100% - level marker can also be used to increase gain, linear downscaling and exponential upscaling. slight snap at 100%. control points disappear if they do not change the angle or two points sit on each other - level-changed waveforms are redrawn to their new scale - vertical marker lines (chop marks) can be grabbed everywhere, not only at the handle … select a slice when clicking anywhere on its card … select the slice in the waveform anywhere on a (short) tap, drags can pan without selecting") · Amends [100](100-marks-sections-and-rails.md)'s hull and its marks' lines; the format unchanged

## Context

Decision 100's hull had three kinds of point: a fade in's knee and a fade out's, each dragged along the time, and the envelope's, dragged anywhere.
A duck's two anchors were envelope points a tap made, a fade's were not points at all, and nothing showed where a slice's level started or ended.
The hull's height was linear to full and stopped there, so it could cut but never raise; the waveform under it stayed as recorded.

## Decision

1. **Each slice has two edges**, its level where it starts and where it ends (`Section.startDb`, `endDb` in `src/core/library/sections.ts`), locked to its marks and moved in level alone; between them, points moved anywhere inside the slice.
   An edge at the foot is silent: the slice fades from it to its first point, or to its last from it, by the recipe's `fadeIn` and `fadeOut` on their curve; a silent edge with no point fades across the slice.
2. **A tap on the level rail** (`hullTap`) near a slice's start sets that edge silent with a point at the hull's level where tapped, near its end alike, between a point 12 dB below the hull; a chop's two new edges take the hull's level where it falls.
3. **Levels are shown with the gain on top**, so the gain's slider and field move every point together; dragged, a point keeps what is shown less the gain.
4. **Height is level** (`src/app/editor/level.ts`): linear in amplitude from silence to full at 70 % of the height, then decibels to +12 dB at the top, snapping to full within 0.6 dB.
5. **What changes nothing goes**: an edge at full beside a neighbour at full is hidden; once a hand lets go (`tidied`), a point within about 4 px of a neighbour or an edge, or on the straight line between its neighbours within 0.3 dB, is taken off; the recipe's envelope keeps only points that change the sound (`simplified`), a read and a write giving back the same recipe.
6. **The waveform is drawn as the hull leaves it** (`levelled`), its peaks made with it so a long take draws from blocks, 120 ms after the hull rests (up to 400 ms for a long take); the take as recorded while the hull is flat.
   The spectrogram is not analysed again: it is darkened by what the hull takes away, a column every 4 px.
7. **A mark's line is grabbed anywhere along it** on the waveform and the picture under it, 12 px wide; the time rail's handle stays, for a finger and the keys.
8. **A slice is chosen by a short tap on it** in a picture (5 px of travel at most; a drag pans), by a tap anywhere on its card, or by its card's title.
9. **Short of room, a mark is a slim grip** (`TimeRail`): on a rail under 480 px wide, or with its next mark under 110 px on, it shows no time and no ×, so a tap beside it chops; grabbed or focused it shows both until the rail is tapped.
   On the level rail a point's × shows once chosen when its neighbour is under 40 px on, and an edge's knob stands just outside its slice, so the point beside it never covers it.
10. **The rails say what they do while empty**: the time rail "click here to chop · drag a mark in from either end to trim", the level rail "fade in · gain · fade out" over each slice with no point shown.

## Why

- **One kind of point at each end**: a fade and a duck are the same edge at a different height, so one gesture covers both, and the edge never wanders off its mark.
- **Linear below full, decibels above**: a cut is read as how much is left, a boost as how many decibels; the snap makes full easy to come back to.
- **Points that change nothing are clutter**: tidying on release keeps the hull to the points a person meant.
- **The waveform is the answer**: a level drawn on the sound shows what the hull does before it is heard.

## Why not the others

- **Edges stored as envelope points**: a fade from −120 dB in the envelope sounds late and steep (decision 100); the recipe's fades stay amplitude fades.
- **A gain point of its own**: the gain already lifts every point; a second handle for it would be two ways to say one thing.
- **Lines grabbable on a picture only by a modifier**: a 12 px strip leaves the rest of the picture to pan.

## Consequences

- The format is unchanged: a slice's silent edges are `fadeIn` and `fadeOut`, its other levels and points the `envelope`.
- `src/core/library/sections.test.ts` holds the edges carried through chops and merges, a recipe read and made back the same, a fade from a silent edge, simplifying, tidying, the levelled take and the level rail's taps.
- The rails, the strip and the level's scale are in `src/ui/` (`TimeRail`, `LevelRail`, `SectionStrip`, `level.ts`), on cell-ui's tokens, for cell-ui; the layers over the pictures stay in `src/app/editor/` while they read core's hull.
- `node tools/editor/e2e.mjs` fades and ducks from the level rail and sets the edge back by its ×, drags a mark's line on the waveform, and chooses a slice by a tap and by its card.
