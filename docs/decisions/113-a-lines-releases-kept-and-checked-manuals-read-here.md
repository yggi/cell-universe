# 113 · A line's releases known, kept and checked; kept manuals read here with pdf.js

**Date:** 2026-12-08 · **Status:** proposed (the owner, 2026-12-08: "downloading and management etc, just not flashing. also a PDF viewer for the downloaded manuals", and pdf.js chosen over the browser's own viewer) · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [014](014-dependencies-earn-their-place.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md), [087](087-a-devices-history-its-page-by-sides-and-its-documents.md) and [091](091-a-device-is-a-page-with-parts.md); its work is cell-universe#81, flashing cell-universe#180

## Context

Decision 077 item 5 made firmware files and their releases items and an update a comparison, but no driver said which releases its maker announced.
The makers serve them differently, as read on 2026-12-08:

- Zoom serves each LiveTrak's latest firmware as a zip on its support page, with no CORS header.
- TE lists the EP-133's OS releases on its downloads page but serves no file; its web updater installs them.
- Novation serves no Circuit Tracks firmware file; Components installs it.

Kept manuals were opened elsewhere or downloaded again. The browser's own PDF viewer is not on every browser: Chrome on Android offers only a download.

## Decision

1. **A driver's hardware says the releases its maker announced** (`Driver.releases`, `src/core/devices/releases.ts`), each with:
   - its line and version, its date where known and its notes;
   - the file its maker serves (URL, format, size, whether a cross-origin fetch is allowed), or else the tool that installs it (`by`);
   - where and when this was read.

   A community line (#86) adds its releases by the same data.

2. **An update is the latest of the line a unit runs against what it runs** (`updateFor`), read, said or assumed as 077 has it: "1.00 said; 1.10 announced, newer". Where what it runs isn't known, it says so and claims nothing. Versions are compared number by number.
3. **A release's file is kept as a `data` page** `firmware/<driver>/<line>/<version>`. Its file sits beside it, named as its maker serves it, as a word. Its frontmatter has `source` (its URL), `hash`, `driver` and `release` (`<line>@<version>`), and `notes` where known.
   - It is kept on a click by the documents' route (`src/app/fetch-file.ts`): fetched where the maker's server allows it, else opened in a tab to be downloaded and then chosen.
   - A release with no file served links its maker's tool.
   - Nothing is fetched on a timer, and nothing is flashed (#180).
4. **A kept PDF is read on its page** (`src/app/PdfView.svelte`) with pdf.js (`pdfjs-dist`, Apache-2.0, pinned exactly, no runtime dependencies).
   - pdf.js is loaded only when a PDF opens.
   - Each page is drawn as it nears the view and let go as it leaves.
   - Any page is reached by its number, and the view zooms.
5. **The makers' update guides are documents**: the LiveTraks' firmware update guides are listed with their manuals.

## Why

- **Data a maker announces, named with its source**: a release is a fact about a device, so it says where it was read. A newer release is said, never fetched unasked.
- **One route for a maker's files**: documents and firmware differ in what they are, not in how a maker's server treats a browser. So both go through one helper and fail the same way into a download by hand.
- **pdf.js earns its place (014)**: drawing a PDF is a problem we would get wrong ourselves, and the browser's viewer isn't on the owner's tablet. pdf.js is loaded lazily, so no other view pays for it.

## Consequences

- The Circuit Tracks (1.2, Components), the EP-133 (OS 2.5.1, TE's updater), the L6max (1.10, a zip) and the L6 (1.20, a zip) say their releases, read 2026-12-08.
- Zoom's page offers only its latest, so a LiveTrak's way back to the release it runs is kept only if it was kept before an update.
- `node tools/firmware/e2e.mjs` covers it at a tablet's 1280 × 800.
- Vite pre-bundles `pdfjs-dist`, so a cold dev server doesn't reload the page the first time a PDF opens.
