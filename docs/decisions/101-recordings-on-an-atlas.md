# 101 · Recordings on an atlas: length down, tone across, loudness as outline, clusters that open as you zoom

**Date:** 2026-12-08 · **Status:** accepted, built in its first rung (the owner, 2026-12-08: "map recordings on a 2d plot by length (short at the top and long at the bottom) and harmony (noise at the left, sine at the right). loudness as outline, quiet is thin, loud is bold. samples are dots, pieces elongate to a pill. clustering and overview is more important than exact axes and positions … group to clusters for too many points, resolving on zoom in. a miniature would be the smart icon for a crate of recordings, the big map the hero of the main recording view, and an alternative to any tabular view of recordings … investigate and mockup first"; after the mockup: "atlas, flatness+clarity, no hard limit for piece, circle or pill results naturally from the length. shorter than length at zoom scale gives a circle (min-width is height), longer expands to pill (scaled width is wider than height). atlas is the recording views default lens … zoom in even more reveals the waveform inside the cartouche (my name for the circle/pill hybrid)") · Builds on [023](023-the-library-is-worked-in-place.md), [030](030-peaks-are-kept-beside-the-library.md), [033](033-tags-suggested-from-features.md), [035](035-a-view-is-a-query-and-a-table.md), [036](036-ticked-pages-are-a-subject.md), [061](061-a-ui-layer-staged-for-cell-ui.md), [084](084-a-hull-a-mix-and-names-suggested.md) and [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md)

## Context

Every list of recordings was a table (`PageTable.svelte`) or a crate's tiles, a recording's waveicon (decision 023) its only picture in a list; what a library holds, where it is thin and what is near what were not visible.
The app already measured most of what an atlas needs (`src/core/audio/features.ts`: length, loudness, flatness, pitch), the pitch-colour contract's hue (cell-ui's `pitchColour`) and a sound's word (`naming.ts`), but kept the features for a session only.

**The word.** "Map" is taken here three times: a drum map (decision 070), the probe's map of a setup's routing (decisions 098 and 099), a device's CC map (decision 055).
The picture is the **atlas**, its small form a **miniature**, and a mark on it a **cartouche** (the owner's word): a circle that stretches into a pill.

## Decision

1. **Where a recording stands** (`src/core/audio/atlas.ts`, pure): down, its length on a log scale from 40 ms to 400 s, ruled at 100 ms, 1 s, 10 s and 1 min; across, its tone, half its spectrum's lines (flatness 0.5 none, 0.0005 all, on a log scale) and half its pitch's clarity, so a kick's few lines without a steady pitch sit between a snare and a bass; places closer than 1.2 % of the height pushed apart a few rounds (`spreadPlaces`), overview over exactness.
2. **Two measures added to `Features`**: `clarity`, the median of the windows' McLeod clarity, and `slopeDb`, the spectrum's fall in dB an octave from third-octave bands, 40 Hz to 16 kHz (white about 0, pink −3, brown −6); the agent's `recording_features` reports both.
3. **Its colour**: with a pitch and a tone of a half or more, the pitch's colour by the contract (lightness held between 38 and 78), as saturated as it is tonal; else its noise tinted brown, pink or white by its slope, greyed as it nears a tone it doesn't hold.
4. **A cartouche** (`src/ui/atlas.ts`): its height 10 px at the whole atlas, growing with the root of the zoom to 56; its width its length at the zoom's scale (0.5 px a second at the whole atlas), never under its height; so a sound is a circle until the zoom makes its length wider than it is tall, then a pill, with no length that makes a piece; its outline as heavy as it is loud (−40 dBFS thin, −3 bold); from 24 px tall its waveform inside, from its kept peaks (decision 030, up to 512 columns) or its icon's outline until they are read, and its title under it.
5. **Clusters** (`src/ui/atlas.ts`): one hierarchy of grids built per set of points (3 to 89 cells down the height), the level drawn the finest whose cells stand 44 px or more across, a cell of six or more a cluster: its count, a ring of up to 36 of its sounds' colours in hue order, the word most of them share (a role from `naming.ts`, never a bare note); tapped, it zooms to fit; at the finest level every point.
6. **The component** (`src/ui/Atlas.svelte`, `src/ui/AtlasMini.svelte`, staged for cell-ui): points in, keys out; dragged to pan, wheeled or pinched to zoom about the pointer (to 64 times), `+`, `−` and `0` from the keyboard, a region ticked by Shift-drag or its tool, a tap chooses, two open; it knows no page and reads only `--cell-ui-*` tokens.
7. **Features kept by hash in this browser** (`src/app/features-kept.svelte.ts`): what `featuresFor` reads before measuring and keeps after, up to 5,000, versioned, so a reload or the batch pass measures nothing twice; an atlas measures what it lacks one at a time in the worker (`src/app/atlas.svelte.ts`).
8. **A lens, the Recordings view's first**: Atlas and Table (the app's `.seg`) at the head of any view of recordings, the choice kept per view in this browser, Atlas by default; a crate's List, Tiles and Atlas; a ` ```query view=atlas ` block draws its recordings on an atlas; under it the chosen recording's line (heard, its facts) and how many are still measured.
9. **A crate's smart icon**: its recordings in miniature in its tree row (`src/app/CrateIcon.svelte`), the whole atlas's extent kept so where they stand is what it says.

## Consequences

- Nothing on the wire or in the library's files changes: features and peaks are read and kept as before, the format stays at version 7.
- Four end-to-end runs that open the recordings' table now tap Table first; `tools/atlas/e2e.mjs` runs the atlas on the seed.
- The setup graph's Svelte Flow is not reused: its pan and zoom come with nodes, edges and handles; SVG holds a few thousand marks, a canvas is the step past it.
- The mockup that came first: [Recording atlas](https://claude.ai/artifact/Q2Pn7EicF9RC244V3PJegi).

## Next

- The other places the mockup showed: Record's takes landing as they end, a chop's slices placed in the editor, a recording's neighbours on its page, a pack composed a cluster a pad, the batch pass a cluster at a time, an agent's `recording_atlas`.
- `src/app/pinch.ts`'s 1-D pinch and the atlas's 2-D zoom made one, and offered to cell-ui (cell-ui#26).
- A place kept beside the library, as peaks are (decision 030), if measuring a new browser's library proves too slow.
