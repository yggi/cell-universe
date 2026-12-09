---
name: mockups
description: Draw a proposal for a page of cell-universe as a mockup with the app's own components and drivers' data, picture it, and write it up as a proposed decision with its gaps. Use when the owner asks for mockups, a proposal of a page or a layout, or to see a page before it is built.
---

# Mockups of a page, before it is built

A mockup is a Svelte page under `tools/mockups/`, served by the dev server alone at `/tools/mockups/#<id>` and never built into the app (decision 130).
It draws a proposal with the app's own components and real data, so what is proposed is what can be built, and every place it can't is a gap worth noting.

## Where things are

- `tools/mockups/index.html`, `main.ts`: the entry; `main.ts` imports the app's fonts and CSS and `src/app/states.svelte` first (the app's import order: importing `devices.svelte` first throws "Cannot access 'devices' before initialization").
- `index.html` puts `class="cell-ui"` on `<html>`, as the app's does: `src/ui/controls.css` draws buttons, selects and sliders only under `.cell-ui`.
- `Mockups.svelte`: the list of mockups (`VIEWS`, an id, a title, notes), each drawn by its id beside its notes; no hash, an index.
- `Head.svelte`: the page head every page shares (decision 130 §1). `DeviceMain.svelte`, `DeviceControl.svelte`, `Instrument.svelte`: decision 130's pages.
- `data.ts`: what the mockups draw, typed: each device's roles from `rolesOf`, its quick actions marked `built`, `elsewhere` or `new` with a note of where or what it needs.
- `shots.mjs`: each id in its `IDS` pictured at 1440 × 900, full page, into `docs/decisions/<NNN>/` (`OUT=` elsewhere); fails on any error logged.

## Making one

1. Look at the page as it stands first: run the app against fakes (`tools/fakes/devices.mjs`, as `tools/<area>/e2e.mjs` do), add the device, open its addresses, screenshot them to the scratchpad and read them.
2. Draw with what exists, in this order: `src/ui/` (TabList, Table, Chip, Dot, Segmented, Slider, Section, Meter), the app's components that take plain props (`DeviceIcon` with `driverOf(id)`, `DeviceFace` with a remote control's `face(channels)` and a `PanelRuntime` a part, `Strips`, `PatchEditor` with `initialPatch()`), webmidi's `Keys` (`onstrike` and `onunstrike` are required; its height is `--wm-keys-height`, not the box's).
   A component that needs the session or a library page is drawn from a fake object cast to its type (`{ name: 'mock/ct' } as DevicePage`), never by changing it.
3. Data comes from core (`driverOf`, `rolesOf`, a driver's parameters, its face); what is made up (a list of patches, a last change) is said to be illustrative in `data.ts`.
4. Mark what is not built in the drawing itself: a dashed outline for new, dotted for built elsewhere, a dashed box saying "as today's …" for a tool that is the app's already.
5. Each view's notes say what moved, what is new and each gap: a fact a driver lacks, a query no store answers, a state kept only for the visit, a component the ui layer lacks.
6. Add the view to `VIEWS` and its branch in `Mockups.svelte`, its id to `IDS` in `shots.mjs`, run `node tools/mockups/shots.mjs` and read every picture before showing it.
7. Write the proposal as `docs/decisions/NNN-slug.md` (status proposed, the owner's words quoted), linking each picture in `docs/decisions/NNN/`, a table of what is built, elsewhere or new, and the gaps numbered; its line in `docs/MEMORY.md`. `npm run verify` checks the links.
8. Once the pages are built, the mockup's views and pictures go; the tool stays.

## Checks

- `npx svelte-check` covers `tools/mockups/` with the app (unused imports fail `npm run verify`).
- Never import a mockup from `src/`: the app knows nothing of them.
