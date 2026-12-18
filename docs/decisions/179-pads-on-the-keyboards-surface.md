# 179 · Pads on the keyboard's surface

**Date:** 2026-12-18 · **Status:** accepted, built (the owner, 2026-12-18: "same widget generalized for drum pads. it maps geometry to events"; "go" on step 2 of #339) · Builds on [118](118-a-drum-score-as-steps.md) and [178](178-keys-a-cell-ui-keyboard.md)

## Context

The keyboard (178) played by every finger, slid from key to key, and kept what is shown apart from what sounds; the pads were played a pointer a button, at a fixed velocity of 100, with no slide and one lit set.

## Decision

1. **One surface core** (`src/ui/surface.svelte.ts`, `Touches`): its regions are the elements that carry a note (`data-note`), found under each finger by the point it is at, so a geometry is only how they are laid out. A finger is a pointer of its own (16 at most); sliding off a region onto another lets the one go and strikes the other; two fingers on one sound it until the last lifts; lower on a region is louder (32 to 127); Space or Enter on the focused one strikes it at 100. It says `onnote({ note, velocity, on })` and plays nothing.
2. **The keyboard and the pads are two layouts of it**: keys over white keys (178), and pads in a grid, 1 to 64, `columns` to a row (1 to 8; 4 to 8 by how many where unsaid).
3. **The pads take the keyboard's two inputs**: `shown` lit faintly, `sounding` and the pads held lit full.
4. Where pads come from is unchanged: a device's voice of drums from its driver (decision 068), this computer's from the voice chosen.

## Why

- **One way to play by hand**: a person's fingers do the same on keys and on pads, and the next layouts (a strip, an XY pad, a device's own grid) need only their geometry.
- **Found by the point, not by sums**: hit-testing the elements drawn keeps a layout's geometry in its CSS alone, and a black key over a white is right by its stacking.

## Consequences

- An XY or ribbon layout gives more than a note (a position, a pressure); it waits until a processor or an instrument takes one (#339 step 5).
- `tools/device-page/e2e.mjs` holds the Circuit Tracks' drums struck by two fingers at once, one sliding onto the next pad.
