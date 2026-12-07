# 017 · Three panes and a dark instrument: the library's tree, the open view, its context; dark first, one accent, the kinds by a code

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05: "3 pane layout. left sidebar is browser (tree-view) with search/filter for items. center is view/editor for current item. right sidebar is context-toolbar … keep dark/light theming, focus on dark mode. bold, clear, minimal interface. high contrast, functional. serious instrumentation"). Supersedes decision 016's layout; its touch targets, `<dialog>`s, fading status and `dvh` stand.

Amended by [076](076-the-side-pane-is-four-tabs-of-the-bars-icons.md) (2026-12-07): the right pane is four tabs, the context one of them, open until the person closes it rather than only where a provider has something to say.

## Context

Decision 016 gave a sidebar of views and, per view, a list beside the open page.
The owner asked for three panes over the whole library, views that know their kind, views a driver gives, a home with overviews, and a look for working in: dark, bold, plain.

## Decision

- **Three panes under a bar** (`src/App.svelte`):
  - **the tree** (`Tree.svelte`): the places (home, devices, compose, import), then every page by kind and folder; a search over titles, names and tags (`/` focuses it), filters by kind and by tag; a kind's head opens its view; a page can be dragged into the composer;
  - **the view** in the centre: home, a kind's table, a page, a device, the composer, the import;
  - **the context** (`Context.svelte`): the open page's kind (to change it), path, tags, its file and its page to download, the crates and packs it is in (to put it in or take it out, or a new crate made with it), its links both ways, its frontmatter; with no page open, the view's own context (the MIDI connection and the drivers; where the library lives).
- **The panes become drawers** where the screen has no room (`layout.svelte.ts`): the context below 1360 px, the tree too below 900 px; a 10-inch tablet in landscape keeps the tree beside the view, in portrait both are drawers, opened from the bar.
- **Views by kind** (`KindView.svelte`): a table with the columns a kind has (a recording's length, rate, channels and depth, an instrument's engine and category, a bundle's layout and what it holds, a crate's members), sorted by any, filtered, a recording heard from its row.
- **A page by its kind** (`PageView.svelte`): a recording's scope, transport and readouts; a score's view; a patch's readouts; a crate's members in order, moved and taken out; a pack's slots; a snapshot's placements; a device's panel.
- **A driver gives its devices' views** (`src/app/drivers/`): a panel by the driver's id, fed what the device holds as read or last saved; the Circuit Tracks shows its two synths' patches, the EP-133 its sounds and the pull of its samples with progress and a stop (cell-universe#3); a driver with none gets the list of its slots. The views live in the app, keyed by core's driver id, so core stays pure.
- **Edits are whole pages written through the session** (`edits.svelte.ts`); a crate's members are rewritten by `src/core/library/crates.ts` (its other keys and prose kept), a pack's slots by the composer's own functions.
- **The look** (`src/app/theme.css`): every colour a token, dark first (near black, white text, one amber accent), light kept behind a switch in the bar and remembered in this browser; a kind marked by a three-letter code (REC, SCO, INS, PRC, BDL, CRT, DEV, DAT, TXT, SNP for a snapshot) coloured by its group (static, transform, hold); numbers and paths in monospace, labels in spaced capitals, square corners, readouts as panels of cells.

## Why

- The tree over the whole library makes every page one click away from any view, and the views free to show a kind as it is.
- The context beside the view keeps what a page is apart from what it holds: the centre is for hearing and editing, the side for filing.
- A code reads faster than a word at a glance, and colour by group says what a thing does with a stream.
- Tokens keep both themes in one place; a theme stored per browser needs no library change.

## Consequences

- Checked in Chromium at 1440 × 900, 1280 × 800 and 800 × 1280 with touch, and 390 × 844, dark and light: no sideways scroll, the drawers open, pick and close, a crate made and filled from the context pane, no console errors. Not yet on the tablet itself, nor with a device plugged in.
- `Browser.svelte`, `Overview.svelte` and `DeviceCard.svelte` are gone; `PageList.svelte` stays for the composer's picker.
- A large library's tree draws every page of an open kind; a virtual list (decision 014's fallback, virtua) waits until one is slow.
