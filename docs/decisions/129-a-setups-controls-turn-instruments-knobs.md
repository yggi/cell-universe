# 129 · A setup's controls turn instruments' knobs

**Date:** 2026-12-09 · **Status:** accepted (the owner on cell-universe#202, 2026-12-09: "bindings belong to the setup, not the performance. a performance (can) require a setup though"; "the knobs can move together, accepted") · Builds on [080](080-the-clock-followed-led-sent-and-kept-on-a-setup.md), [095](095-this-computer-leads-a-run-and-routes-midi-through-webmidis-matrix.md), [096](096-a-tree-row-reads-and-the-midi-tab-is-a-grid.md), [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md), [115](115-a-controllers-knob-learned-onto-a-performances.md), [122](122-an-instrument-is-played-from-its-page.md) and [123](123-an-instrument-plays-once-its-preconditions-hold.md); replaces 115's keeping

## Context

Decision 115 kept a controller's bindings in this browser, by the score they performed and the part they turned: a binding was lost with the browser, unknown to an agent, bound to a port's id rather than a device, and absent from an instrument's own page.
What a controller turns is a fact of the room, like its cables and its clock: the setup's.

## Decision

1. **A setup keeps its `controls`** ([format](../format.md)): each the device a control change comes from (a page, not a port), its `channel` (1 to 16) and `cc` (0 to 119), and what it turns, `to` (an instrument's page, or a device's) with its `voice` where a device's, and the `knob` (`setupControlsOf`, `src/core/format/library.ts`).
2. **A control turns its knob wherever its instrument plays while the app runs on the setup** (`setups.loadedPage()`): on the instrument's page, and on every voice of it in a performance, whatever part it plays; two parts on one instrument move together (`voicesTurned`, `src/core/perform/learn.ts`).
3. **A knob has one control, and a control turns one knob**: binding either lets go of what it had (`withControl`).
4. **Learn binds the next control change heard** onto the loaded setup's page, with an Undo (`src/app/knob-learn.svelte.ts`), on a performance's knobs and on an instrument's page alike; a controller with no device page is added, and with no setup loaded one is made of what is plugged in, named after the controller, and loaded, all in the same change.
5. **A performance may name the setup it is performed with**, `setup` in its `parameters`, a link (`src/core/perform/performance.ts`); while the app runs on another, a line says so with the fix _Run the app on …_ (its clock and patch chosen and it loaded, `setups.runOn`), and it doesn't play (`setupReadiness`, `src/core/perform/readiness.ts`).
6. **Bindings this browser kept by decision 115 move once onto the loaded setup**, each by the device its port is now; those whose port is no device's stay kept until it is (`movedBindings`).
7. It only listens: no control is sent to a device.

## Consequences

- A controller's bindings travel with the library, are read and written as any page, and follow a device across ports.
- `controls` and a performance's `setup` are keys a reader passes by, so the format stays at version 7.
- Loading another setup changes what the controller turns; a performance that names its setup says so before it plays.
- An agent's tools to bind and read controls, and a control sent back to a controller's lights, wait (cell-universe#202).
