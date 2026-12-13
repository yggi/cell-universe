# 165 · Patches found by facets and drawn from their bytes

**Date:** 2026-12-13 · **Status:** accepted, built (the owner, 2026-12-13: "patch loader: filter by category, genre and tag"; "smart icons for patches"; on its plan's third and fourth steps: "go ahead with the next steps") · Builds on [045](045-circuit-tracks-face-memory-and-editor.md), [072](072-an-item-has-one-face-in-three-sizes.md), [107](107-a-layout-set-and-the-shared-marks.md) and [158](158-devices-by-presence-a-line-that-opens-into-its-card.md)

## Context

A Circuit Tracks' Use › Patches listed every patch page in one table, its category, genre and tags as columns, with no way to narrow it; a patch had no picture, where a recording has its outline.

## Decision

- **A list is found by facets** (`ui/facets.ts`, `ui/Facets.svelte`): a search, then a row of chips per facet, each with how many pressing it would show, counted over what the other facets and the search let through; within a facet any value, across facets every one. Patches' facets are category, genre and tag; what is picked is kept per device in this browser (`ct-patches.<device>`).
- **With nothing picked, patches are grouped by category**, each group a `Fold` (decision 158) naming its first few; picked, one table.
- **A patch is drawn from its own bytes** (`core/engines/circuit/sketch.ts`'s `sketchOf`, `ui/PatchIcon.svelte`): its amp envelope as a line, the area under it as bright as its filter is open, a peak for its resonance, its oscillators' waves as glyphs, a speckle for noise, tinted by its category's hue. Read once per page from its file at hand, never fetched (`sketches.svelte.ts`); on the patch list and on a patch's page, where it follows the edits.

![Patches grouped by category, each drawn](165/patches.png)
![Pad picked](165/patches-pad.png)
![A patch's page](165/patch-page.png)

## Why

- **Counts that say what a press shows** keep a chip from leading to nothing; a facet's own pick doesn't narrow its counts, so more of it can be added.
- **A picture from the bytes, not from a name**: two pads named alike sound unlike, and their envelopes and filters say how.
- **In the ui layer, the picture's data plain**: another engine's driver gives the same sketch and the same icon draws it.

## Next

1. The same finder on Programs, and on other drivers' patch lists.
2. The icon on patch pills and cards and in the play widget's head.
3. A project's patches and scenes once read (#306).
