# 072 · An item has one face in three sizes, and the tree shows what is big

**Date:** 2026-12-07 · **Status:** accepted (the owner, 2026-12-07: "samples in pack-view (and elsewhere) should have a play-button and show the waveform and other relevant info at a glance. consider a reusable pill-view as compact smart display element for items … also a larger card-view same idea … leading to a (refactored) page-view as consolidation"; "current setup (and saved setups?) … should appear there and on the homepage"; "devices should have a 'for it' and a 'on it' substructure").

## Context

A page was drawn a different way in each place that listed it: the pack's slots a title and a length, the crate's rows their own play button and outline, Home and Related a kind tag and a link, the page's head a line of its own.
None of them could be heard where they stood except the crate's, and what a recording is (its rate, its channels, its depth) was only in the context pane.
The setups, the current one above all, were a view reached from a button; the views that do something (Record, Import, Compose, the MIDI log, Settings) were in the palette and the action bar only; and a device listed its snapshots and what was made for it in one heap.

## Decision

1. **One face of a page, in three sizes** (`src/app/item/`): a pill (`ItemPill`, a row: play, kind, outline, title, facts, tags), a card (`ItemCard`, a tile: the same with a big play and a wide outline) and a head (`PageHead`, the open page's title with the same line under it).
2. **What a page is at a glance comes from its columns**: a column may give a `brief` ("48 kHz", "mono", "16-bit", "5 held", "3 routes"), and `factsOf` takes the briefs of the columns a kind's table shows, so a table and a face never say a fact two ways.
3. **What can be heard is heard where it stands**: a WAV recording by its file and a MIDI score by the player, one at a time across the app (`item/hearing.svelte.ts`), from a pill, a card or a head.
4. **Every list of items draws them so**: a pack's slots (cards, or pills in rows), a crate's members, Home's last added and saved setups, a device's blocks and a page's related pages; a pill hides its tags, then its facts, as its row narrows, never its title.
5. **The tree shows what is big**: a Setups head always, "Plugged in now" first with its count of devices online, then the saved setups; the views that do something at its foot (Compose a pack no longer among them since decision 093); a repository's head even while empty.
6. **A device has two sides**: on it, the library's pages for what it holds as last read, in its slots' order, then its snapshots newest first by when they were taken; for it, the pages made or kept for it (a `for` link); the same two on its page, as blocks.
7. **A popup stays on the screen** (`src/ui/inView.ts`): a menu opened from a button that wrapped is moved inside the viewport and given a scroll where it is too tall.
8. **The header bar on a phone** keeps the menu, the crumb, the search, the MIDI light, the bell and the context, their words dropped; the crumbs start at the view, the signet being the way home.

## Why

- **One face, three sizes**: a fact, a gesture or a fix added once is everywhere a page is shown, and cell-ui's ui layer (decision 061) gets one component to move, not five.
- **Briefs on the columns**: the table already knew which facts matter for each kind; a second list for faces would drift from it.
- **On it apart from for it**: what the device holds now and what was made to go there are different questions; one heap answered neither.

## Why not the others

- **A face per kind**: a recording, a score and a pack differ in their facts and their outline, which the columns and the waveicon already handle; a component per kind would repeat the rest.
- **Setups as a kind among the others in the tree**: the current setup is no page until it is saved, and it is the one the person asks about most.

## Consequences

- `ItemPill`, `ItemCard`, `PageHead` and `PlayButton` know the app (its routes, its players); each moves to cell-ui once its look and its words come in as props (cell-ui#26).
- `node tools/ep-133/e2e.mjs` (2026-12-07: passes): the device's On it lists the pulled sample and its snapshots by time.
- The crate's own "Play" button is the pill's now; its label is the page's title.
