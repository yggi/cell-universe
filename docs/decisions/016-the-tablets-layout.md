# 016 · The tablet's layout: the sidebar becomes a drawer below 1100 px, an open page slides over its list as a sheet on a touch screen up to 1400 px and on any narrower one

**Date:** 2026-12-05 · **Status:** accepted, its layout superseded by [decision 017](017-three-panes-and-a-dark-instrument.md) (the owner, 2026-12-05: "go ahead. tablet layout", on decision 002's surfaces).

## Context

Decision 002 set the surfaces: the desktop with tree, list and inspector side by side; a 10-inch tablet in landscape with "the same two main panes, the inspector sliding over"; a phone one pane at a time; touch first-class, nothing on hover only.
The app had one breakpoint, 720 px: above it the sidebar, the list and the page shared the width, so a tablet in portrait (800 px) gave the page under half of it.

## Decision

- **Two media queries decide** (`src/app/layout.svelte.ts`, Svelte's own `MediaQuery`, no dependency):
  - the sidebar above 1100 px, a drawer behind a menu button at or below it;
  - an open page as a sheet at or below 1100 px, and on a coarse pointer up to 1400 px; so a 1280 px tablet in landscape slides the page over, and a 1280 px laptop with a mouse keeps three columns.
- **The sheet and the drawer are native `<dialog>`s** (`showModal`): focus kept inside, Escape closes, a tap beside them closes; the address still names the open page, so back and a link work as before.
- **Touch targets are 44 px on a coarse pointer** (the list's folders, the navigation; tag chips 40 px); nothing is reached by hovering.
- **A status fades after 8 s once nothing runs**, and both it and the problems can be dismissed, so the tablet's height goes to the library.
- **Heights are `dvh`**, so a mobile browser's own bars don't cut the sheet.

## Why

- The breakpoints follow the device, not a width alone: a tablet and a laptop of the same width are held differently, and the pointer says which.
- `<dialog>` brings what an overlay needs (focus, Escape, a backdrop, the top layer) from the platform, as decision 014 asks.

## Consequences

- Checked in Chromium at 1280 × 800 and 800 × 1280 with touch, 390 × 844, and 1440 × 900: no sideways scroll, the sheet and the drawer open and close, no console errors. Not yet on the tablet itself.
- The composer keeps picking by tap (a slot, then a page) beside dragging; dragging by long press on touch is not built.
