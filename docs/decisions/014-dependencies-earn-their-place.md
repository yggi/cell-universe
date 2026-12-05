# 014 · Dependencies earn their place: no runtime dependency until a hard problem needs one; Svelte Flow for the setup's graph, when it is built

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05: "yes, svelte flow only, when we need it", on the survey below).

## Context

The app has no runtime dependency: Svelte, Vite and the family's packages at tags (webmidi; ep133-sysex next) are all it builds from.
The owner asked which Svelte 5 UI libraries would help, "but be critical, we want to keep external dependencies low".
A survey on 2026-12-05 (npm's metadata and the projects' docs, read; GitHub's numbers and bundle sizes not verified; nothing tried on the tablet) set each need against the candidates.

## Decision

- **A dependency is taken only for a problem we would likely get wrong ourselves**, and pinned to an exact version; a component kit that brings a styling system (Tailwind) never.
- **The family's own components come first**: webmidi's patch matrix, setup picker and panels (fader, knob, pads, XY pad, keys); a primitive several apps need goes to a family package, not to each app.
- **Svelte Flow (`@xyflow/svelte`, MIT, native Svelte 5) is the one planned dependency**, for the setup's node graph (yggi/cell-universe#6), taken when that view is built and its 2.0 series has settled; it brings four d3 modules (zoom, drag, selection, interpolate).
- **Written here**: dragging into slots (pointer events, and a keyboard path of pick then place), the virtual list (fixed rows), dialogs, popovers, tooltips and tabs (the platform's `<dialog>`, `popover` and anchor positioning), the waveform and the piano roll, small rune helpers (`svelte/reactivity` has `MediaQuery`).
- **Fallbacks, named so they are not re-surveyed**: virtua (no dependencies) if rows of varying height are needed; bits-ui (headless) if several comboboxes and menus are.

## Why not the others

- shadcn-svelte, Skeleton (v5, about 30 zag-js packages), Flowbite (apexcharts, date-fns), svelte-ux and LayerChart need Tailwind or bring 20 and more dependencies.
- melt: no release for 11 months, and a test library (jest-axe) among its runtime dependencies.
- wavesurfer.js would own the rendering and the playback, and its regions don't edit fades; peaks.js is LGPL and needs konva; no library draws a piano roll.
- runed adds three dependencies for helpers of 15 lines each.

## Consequences

- The setup view starts on webmidi's matrix; the free-form graph follows with Svelte Flow when the matrix is not enough.
- A new dependency names its reason in the decisions, as this one does.
