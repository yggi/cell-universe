# 061 · A ui layer, staged here for cell-ui

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "attach cells-ui, look for the 'move stuff from universe' issue, check for staleness and give all movement candidates a senior treatment, so we avoid release churn for small fixes later").

Amended by [076](076-the-side-pane-is-four-tabs-of-the-bars-icons.md) (2026-12-07): `NoticeBell` gave way to `NoticeList`, the notices drawn in the side pane's log tab.

Done (2026-12-18): the layer is cell-ui's, `@yggi/cell-ui/ui` (its decisions 009 to 014, tags v0.8.0 to v0.10.0), and the app imports it from there; `src/ui/` keeps the sampler's rails (`TimeRail`, `LevelRail`, `RailHints`, `SectionStrip`, `SliceCards`, `level.ts`, `scale.ts`), to be reconciled with cell-ui's edit layers. The keyboard and pads are cell-ui's `Keys` and `Pads` (its 011), the level maths `@yggi/cell-ui/dsp`, `LiveFlow`, `LevelLanes` and `Atlas` its widgets; a lamp's state reaches its faces as a `Tone` and `busy` (`lampFace`).

## Context

yggi/cell-ui#26 lifts the app components that know no library into cell-ui's new `src/ui/` layer (`@yggi/cell-ui/ui`, accepted by the owner on 2026-12-06), one a pull request, cell-universe moving to each at the tag that ships it.
Its survey was made at 37d4e37; since then the components took the app's singletons (`notices`, `dialogs`, `session`), its router, its kinds, its global classes (`.ghost`, `.label`, `.num`) and the controls' look in theme.css (decision 042), and three widgets grew beside them.
Lifted as they stood, each would need an app adapter written in cell-ui's pull request and found wanting in cell-universe's, a tag for each small fix: the churn the owner wants to avoid.

## Decision

- **`src/ui/` is a layer here, cell-ui's `src/ui/` in waiting**: what it holds moves there as it is, and cell-universe then imports it from the tag in place of the folder.
- **It knows no app**: it imports nothing but itself and Svelte; every word it shows is a prop with an English default; a singleton is an instance the app makes and hands in (`Notices`, `Dialogs`); what is the app's (its pages, its router, its storage) comes in as props or callbacks.
- **Its look is tokens**: `--cell-ui-*` (`tokens.ts`), each with its dark default in `controls.css`, which also draws the controls (a button, a field, a select, a box, a dot, a slider, a file picker, a busy mark, a segmented choice) under `:where(.cell-ui)`, no heavier than the bare element, so an app's own rule wins; an app puts `cell-ui` on its root and maps the tokens (theme.css). The tokens do not repeat the views' (cell-ui's decision 003); the red of a loss is `--cell-ui-danger`, since `--cell-ui-warn` is the views'.
- **What it holds**: `Glyph` and its glyphs (the app's icon set extends them), `typing`, `TreeView` (its drag type a prop), `Notices` with `Toaster` and `NoticeBell`, `Dialogs` (ask, text, choice, and an app's own kinds by a snippet: the library's page picker stays the app's, `PagePick.svelte`), `Palette` (its commands, its recent ones, and a `search` the app gives), `TagEditor`, `Waveicon` (the drawing, read lazily by `onseen`), `Splitter`, `NumberField`, `Slider`, `Spinner`.
- **A test holds it** (`tools/ui.test.ts`): no import outside it, no `var()` but its tokens and what it sets itself, every token with a default and a mapping.

## Why not the others

- Lifting each into cell-ui as it stands and adapting there: the adapter is designed blind in cell-ui and tried in cell-universe, a fix a tag.
- Each component styling its own buttons: the controls' look written a dozen times, and drifting.
- Global `.ghost`, `.label`, `.num` classes shipped by cell-ui: an app's own class of the same name would be painted by them.

## Consequences

- Moving a component is a copy and an import path; cell-ui#26's issue is the order and the bounds (the tree at 5,000 nodes in 16 ms a key, the palette 5,000 commands in 8 ms a keystroke), measured there in its demo.
- What stays the app's: `Tree.svelte`, `PageList.svelte`, `PageTable.svelte`, `KindTag.svelte`, `PagePick.svelte`, `LibraryPalette.svelte`, `PageTags.svelte`, the app's `Waveicon.svelte` and `waveicons.svelte.ts`, `kept.ts` (this app's storage), `dnd.ts` (this app's drag vocabulary).
