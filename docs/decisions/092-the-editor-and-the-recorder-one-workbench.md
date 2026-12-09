# 092 · The editor and the recorder, one workbench

**Date:** 2026-12-07 · **Status:** proposed, the editor's panel and foot superseded by [120](120-each-slice-a-card-of-its-own.md) (the owner, 2026-12-07: "refactor and abstract edit and record to a set of generalized shared components, gentle alignment and improvement of their ui and functionality") · Builds on [061](061-a-ui-layer-staged-for-cell-ui.md), [079](079-a-picture-small-on-its-page-and-large-on-a-tap.md), [082](082-the-editor-held-in-view-its-cuts-named-by-sound.md), [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md) and [090](090-the-sample-recorder-one-sheet-over-a-rolling-buffer.md)

## Context

The sample editor (decision 082) and the sample recorder (decision 090) were each one sheet that never scrolls, in the same `Expand`, with the same parts: tools, pictures, a row of slices, tabs over a pane of a fixed height, and a foot that plays and keeps.
Each part was written twice and had started to drift.
The editor's tabs had an underline and counts, while the recorder's had a coloured border.
The editor's menus closed on a tap elsewhere, and the recorder had no menus.
The editor's slices were cards with names and tags, and the recorder's were chips.
The editor's keys were named commands, and the recorder's were a switch on the key.
The editor's New was green as decision 089 keeps a safe New, and the recorder's Keep was a plain button.

## Decision

1. **One workbench** (`src/ui/Workbench.svelte`) lays out both sheets from the top:
   - its tools;
   - the stage, which takes what the rest leaves;
   - a strip;
   - a panel;
   - what needs saying;
   - a foot, with what plays on its left and what keeps on its right.

   While the stage is live (armed or playing) it carries the hairline on its top edge; while it records, a red one. On a phone the foot's two sides flow as one row that wraps.

2. **The parts it is made of are the ui layer's** (decision 061: Svelte alone, `--cell-ui-*` tokens):
   - `Tabs`: a tablist moved through by the arrows, Home and End, with a count and a hot count, over a pane of a fixed height; its row alone is `TabList`, which a view whose tabs choose what a list below shows uses bare (a patch's pages, a composer's slots, a crate's kinds, a bundle's lists, the setup shown), with a tab's own content and what sits at the row's end;
   - `Popover`: one open at a time, closed by a tap elsewhere or by Escape, which leaves the sheet open;
   - `KeyList`: the keys and what they do;
   - `Field`: a name, its value beside it, a dot where it differs from what is kept, and an optional switch before it;
   - `Pill`: the head's word, grey, quiet, live, amber or red;
   - `KeepButton`: `new` green, `change` neutral, `danger` red-edged, keeping its colour as an outline while off.
3. **The slices are one row of cards** (`src/app/SliceCards.svelte`).
   - Each card shows its number (heard from it), its name, and its length, peak and pitch.
   - The editor's cards are named, tagged and left out.
   - The recorder's are chosen, heard and kept by hand from the card itself, while the buffer holds them.
   - The card chosen carries the hairline.
   - On a phone the tags row is left out; the tags are still in the Changes tab.
4. **Commands are declared per surface** (`src/app/commands.ts`). Each command is an id, a label, its keys as shown and the keys it binds, plus a value from 0 to 1 for a knob.
   - The open surface's keys are on the window, and its `run` is the one a MIDI binding reaches (`surfaces`, `runCommand`).
   - The recorder joins the editor's set:
     - Space or H to hear or stop;
     - 1 to 9 to choose and hear a slice;
     - `[`, `]` and the arrows to move between slices;
     - A, R and M as before;
     - K or Ctrl Enter to keep;
     - E to open the last take.
   - Both list their keys in a menu.
5. **Gentle alignment**:
   - The recorder gains a live picture of the input under its buffer (spectrum, scope, waterfall or tuner, those Settings runs), as the editor has its spectrogram, in place of a grid in the Input tab.
   - The recorder's settings are fields like the editor's, the buffer's length among the input's.
   - The monitor also sits in the Input tab, and on a phone only there, so the recorder's foot is one row.
   - Its Record button says "Stop recording" while it records, apart from the playback's Stop.
   - Its Keep is a safe New.
   - The editor's changed values say so by the same dot, and its effect's sliders are fields.

## Why

- **Once, not twice**: a sheet that never scrolls is a layout, and the next surface (a score's roll, a multitrack's mixer) takes it as it is.
- **The ui layer gains what it lacked**: tabs, a menu and a field are what any app's panels need, so they wait in `src/ui/` for cell-ui as decision 061 stages them.
- **One way of saying things**: the same tab, menu, field and colour mean the same in both, and the hairline and the verdicts are decision 089's.
- **The recorder learns from the editor**: a slice is heard and kept from where it is seen, by keys as well as taps.

## Consequences

- `src/app/editor/commands.ts` and `SliceLegend.svelte` are gone, now `src/app/commands.ts` and `src/app/SliceCards.svelte`.
- `tools/sampler/e2e.mjs`, `tools/record/e2e.mjs` and `tools/editor/e2e.mjs` read the cards (`.cards .card`) and "Stop recording".
- A MIDI binding for either surface is still to come; it runs through `runCommand`.
