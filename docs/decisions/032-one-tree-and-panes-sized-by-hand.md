# 032 · One tree, actions where they belong, panes sized by hand: the library's sidebar is one tree, searched and filtered at its top

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "left sidebar: combine to one global tree view, with search and filter at the top. actions like record, import, compose go the context or the relevant view, home in the sidebar can be dropped, tags is a folder"; "top bar: improve the breadcrumbs"; "resizable sidebars"; "logical groupings and associations. a device (tracks) shows its bundles (packs), etc."; "less wasted space with view-headings").

## Context

Decision 017's sidebar was two lists: places (Home, Devices, Compose, Import, Record, Tags, MIDI log) above the pages by kind, with the search and two rows of filter chips between them.
Half of the places were actions, not places; Home repeated the brand; the tags were a view apart from the tree; a device and the packs made for it, or a crate and its pages, stood apart.
The panes had fixed widths, and every view opened under a title of 2.2 rem and a paragraph saying what the context pane already said.

## Decision

**The sidebar is one tree** (`src/app/Tree.svelte`): a search and a filter button at its top (the kinds and the most used tags fold out under it; what is on shows as pills with a Clear), then Devices, the kinds, and Tags as a folder of tags, each tag a branch of its pages.
A head opens its view, a tag its view, a page its page; Escape in the search clears it, `/` focuses it.

**A page opens onto what it holds** (`src/app/places.ts` then; since decision 034 the relations in core): a device onto the bundles laid out for its driver (a layout `circuit-tracks/pack` is the Circuit Tracks'), its snapshots (latest first, shown there and not under Bundles) and the instruments of the engines it hosts; a crate onto its members, a bundle onto its slotted pages, three levels deep and never round a cycle.
The same page may stand in several places; the row chosen stays chosen, else its home row (its kind's, or its device's for a snapshot), whose branches open.
The device's page and its context say the same: the bundles for it, its snapshots, its instruments.

**Actions go where their work is**: Import, Record and Compose sit in the context pane's Do block for the views they serve (the library, recordings, scores, bundles), beside + Crate, + Note and + Bundle, and in those views' bars; the MIDI log is reached from the devices' view and a device's context, and the bar's REC shows while it records a trace; a pack's context opens it in the composer.
Every one stays in the palette (Ctrl K).

**The bar's trail** (`src/app/Crumbs.svelte`): Library › the view, or Devices › the device for a snapshot › its folders (a long path its first and last, the whole in the title; a folder named as its view left out) › the page with its kind's code, then ‹ n/m › to step through the pages beside it and ▾ to list them.

**Panes are sized by hand** (`src/ui/Splitter.svelte` since decision 061): the tree's and the context's inner edges drag, from 200 to 560 px and 240 to 600 px; the arrows move one 16 px (Shift 64), Home and End go to the least and most, Enter or a double click to the default (288 and 320 px); the widths are kept in `localStorage`. The breakpoints of decision 017 stand.

**A view's head is a line**: the title at 1.15 to 1.4 rem with its label beside it, and what the view is in one line that opens on hover; the view's padding is 1 rem.

## Why not the others

- **Tabs over the sidebar** (pages, devices, tags): what the owner asked for is one tree, and a tab hides the associations this draws.
- **Home kept as a row**: the brand and the trail's Library go there already.
- **Folders as links in the trail**: a folder is no view; filtering the tree by it is a later step if wanted.
- **A splitter library**: the drag, the keys and the kept width are sixty lines (decision 014).

## Consequences

- Decision 017's places and its sidebar's filter rows are superseded; its panes, drawers and breakpoints stand.
- `TreeView` takes the open row as a predicate, since a page may stand in several places, and brings it into sight when it changes.
- Nothing about the library's files changes; nothing is written to a device (decision 004).
- Checked by hand in headless Chromium at 1440 and 800 px with the fixture pack and a Circuit Tracks page; `src/app/places.test.ts` holds the groupings.
