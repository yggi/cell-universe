# 101 · Recordings on an atlas: length down, tone across, loudness as outline, clusters that open as you zoom

**Date:** 2026-12-08 · **Status:** proposed, a design and a mockup; nothing of it built (the owner, 2026-12-08: "map recordings on a 2d plot by length (short at the top and long at the bottom) and harmony (noise at the left, sine at the right). loudness as outline, quiet is thin, loud is bold. samples are dots, pieces elongate to a pill. clustering and overview is more important than exact axes and positions … group to clusters for too many points, resolving on zoom in. a miniature would be the smart icon for a crate of recordings, the big map the hero of the main recording view, and an alternative to any tabular view of recordings … investigate and mockup first") · Builds on [023](023-the-library-is-worked-in-place.md), [033](033-tags-suggested-from-features.md), [035](035-a-view-is-a-query-and-a-table.md), [036](036-ticked-pages-are-a-subject.md), [061](061-a-ui-layer-staged-for-cell-ui.md), [084](084-a-hull-a-mix-and-names-suggested.md) and [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md)

## Context

Every list of recordings is a table (`PageTable.svelte`) or a crate's tiles (`CrateView.svelte`), and a recording's waveicon (decision 023) is its only picture in a list.
A library of hundreds of one-shots, loops and field recordings reads as rows; what it holds, where it is thin and what is near what are not visible.
The app already measures what a map needs: `src/core/audio/features.ts` gives length, loudness, spectral flatness and pitch; `hue.ts` and cell-ui's `pitchHue` give the pitch-colour contract's hue; `naming.ts` gives a sound's word (`kick`, `pad c3`).
Those features are kept for the session only (`suggest.svelte.ts`), while waveicons' outlines are kept in this browser by hash (`waveicons.svelte.ts`): two caches of the same shape.

**The word.** "Map" is taken here three times: a drum map (decision 070), the probe's map of a setup's routing (decisions 098 and 099) and a device's CC map (decision 055).
This record says **atlas** for the picture, and its small form a **miniature**; the owner's to confirm, and to write in the hub's glossary if another project uses it (the charter's rule 11).

## Decision (proposed)

1. **Where a recording stands** (`src/core/audio/atlas.ts`, pure): down, its length on a log scale (40 ms to 400 s, gridded at 100 ms, 1 s, 10 s, 1 min); across, its tonality, 1 less its spectral flatness weighted by pitch clarity; overlaps pushed apart a few rounds, since overview counts over exact place.
2. **How it is drawn**: a sample a dot, a piece (4 s or more, or a loop or score rendered) a pill, longer the longer it lasts; its outline's weight its loudness (−40 dBFS thin, −3 bold); a tonal sound in its pitch class's hue by the contract, as saturated as it is tonal; a noisy one tinted by its spectrum's slope, brown (−6 dB per octave), pink (−3), white (0); between them a grey mix.
3. **A new measure**: the spectrum's slope in dB per octave, added to `Features` beside flatness, measured over the same mean spectrum; the agent's `recording_features` gains it (decision 065).
4. **Clusters** (`src/core/audio/clusters.ts`, pure): a hierarchy over the places built once per set of pages, each level a grid in the atlas's own units, so a cluster stays put while panning; the level drawn is the finest whose cells are at least 44 px on the screen, a cell of six or more a cluster: a ring of its sounds' colours, its count, its word (`naming.ts`, the commonest, or two); tapped, it zooms to fit.
5. **The component** (`src/ui/Atlas.svelte`): points in (key, place, colour, weight, shape), the chosen key and the ticked keys out; pan by drag, zoom by wheel and pinch, tick by Shift-drag or its tool; it knows no page and reads only `--cell-ui-*` tokens (`tools/ui.test.ts`); SVG to about 2,000 marks, a canvas past it.
6. **2-D pan and zoom** (`src/ui/viewport.ts`): `src/app/pinch.ts`'s 1-D pinch generalised to two axes, the editor's pictures moving onto it, and offered to cell-ui (cell-ui#26), where pinch.ts already says it belongs.
7. **One cache for what is read from a file** (`src/app/measured.svelte.ts`): queued two at a time, kept in this browser by the file's hash, asked when first seen; waveicons' outlines and the features both through it, so an atlas of 1,000 recordings draws from what is kept and measures only what is new.
8. **A lens, not a view** (`src/ui/Lens.svelte`, lifted from CrateView's List and Tiles): Table, Tiles and Atlas over the same pages wherever `PageTable` lists recordings (a kind's view, a crate, a tag, a query block); the choice kept per view in this browser; the selection (decision 036), playback (067) and drops (038) the same in each.
9. **Declared, not wired** (`src/app/contrib/atlas.ts`, one provider): the lens on recordings' views and crates; a fence's argument, ` ```query view=atlas `, so a page or a layout's area (the control room's) draws a query as an atlas; a crate's miniature as its icon in the tree, its card and its head; a recording page's neighbours block (the seven nearest); an agent tool, `recording_atlas`, answering with the clusters in words.
10. **The miniature**: the same places at 16 to 96 px, the atlas's whole extent kept so a crate's position is what it shows (drums a spray at the top left, pads a smear at the bottom right), dots only, no outlines under 48 px, a faint cross to read it by.
11. **Elsewhere, by the same component**: Record's session takes landing as they end, the newest ringed; a chop's slices placed in the editor; a pack composed a cluster per pad; the batch pass of suggested tags taken a cluster at a time.

## Consequences

- Nothing on the wire or in the library's files changes: the features and places are measured and kept in this browser, never written to a page; the format stays at version 7.
- A library opened on a new browser measures again; a kept place beside the library, as peaks are (decision 030), is the step after if that is too slow.
- The setup graph's Svelte Flow is not reused: its pan and zoom come with nodes, edges and handles; the dependency stays the graph's alone (decision 014).
- The mockup: [Recording atlas](https://claude.ai/artifact/Q2Pn7EicF9RC244V3PJegi), 360 made-up recordings, the app's tokens, a stand-in tone or noise on a tap.

## Open

- The word: atlas, or another the owner prefers.
- Tonality: flatness alone, or flatness and pitch clarity (a kick is low-flatness and unpitched); to be tried on the seed and the owner's library.
- Where a piece starts: a length (4 s), a tag (`loop`, `long`), or what decision 012 says a recording is part of.
- Whether the atlas is the Recordings view's default lens or its second.
