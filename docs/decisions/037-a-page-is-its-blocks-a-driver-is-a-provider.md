# 037 · A page is its blocks, a driver is a provider

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "very good, go ahead as proposed", the plan's step 4 after decisions 034 to 036).

## Context

After decision 036 a page's actions, sections, columns and ticks were declared, but its centre was still a chain of cases in one file: a recording's editor, a score, a trace, a Circuit Tracks patch, a cells item, a crate, a bundle, a Circuit Tracks project, a snapshot, a device.
A driver reached the app through `DRIVER_VIEWS`, a map from its id to a panel that `DevicePanel` looked up; its other faces (hearing a recording as it plays one, a patch's readout, the EP-133's pull) were buttons in the views they appeared in.

## Decision

**A page is its blocks** (`Block` in `src/app/contrib/types.ts`), as SilverBullet's widgets: a provider declares a block `on` a subject, `when` it fits, an `order`, a component with the props it makes of the subject (or a line of text), whether it is shown in a card (`compact`), and what it `replaces`: a block that fits stands in for the one it names.
The shell asks `blocksHere(subject, compact)`; `Blocks.svelte` draws them in the page (`PageView`) and in a device's card (`Devices`).

**What every page shows by what it is** is one provider (`src/app/contrib/bodies.ts`): a recording's editor and readout, a score, a trace, a cells item, a crate's members, a bundle's slots, a snapshot; for a device, its state (`DevicePanel`), its slots, its remote control while online and its named controls.
The open page's file is read once (`opened.svelte.ts`) for whichever blocks show it.

**A driver is a provider** (`src/app/drivers/circuit-tracks.ts`, `ep-133.ts`), listed in `DRIVER_PROVIDERS`: its panel `replaces` the generic slots, and it declares whatever else it brings: the Circuit Tracks a patch's readout and what a project is (in place of the bundle's slots), the EP-133 pulling or listing its sounds and stopping a pull, each a recording heard as its device plays it (`hearAs`).
What a device holds is asked of `devices.holdingOf(page)`, the latest snapshot or this session's read, by any block.

**`Readout.svelte`** draws facts in cells wherever they are shown (a recording's, a patch's, a snapshot's, a device's); **`Placements.svelte`** a bundle's or a device's slots.

## Why not the others

- **Exactly one body per page, chosen by priority**: a device shows its state, its holdings, its remote control and its controls; a page is several blocks, and `replaces` says the one thing a priority would.
- **A driver's views in core beside its driver**: core stays pure (no Svelte); the app keys its provider by the driver's id, as core keys its driver.
- **Hearing as a device in a transport row**: it is an action on a recording, offered by each driver with a target, and the palette finds it.

## Consequences

- Next: drops declared as what a target takes; then `TreeView`, `Resizer`, `ActionBar` and the registry are stable enough to lift to cell-ui.
- A new driver's face in the app is a provider file and a line in `DRIVER_PROVIDERS`; a driver with none gets the generic device blocks.
- `src/app/contrib/contrib.test.ts` holds which blocks a page draws; nothing about the library's files changes; nothing is written to a device (decision 004).
