# 168 · Setups as a table and in layers: the current one first, a base under a setup, what must be absent, ranges

**Date:** 2026-12-13 · **Status:** proposed, built on the owner's go (the owner, 2026-12-13: "main page: a table of setups, the current setup first, which match and which don't; current setup: a setup page like others, the first among peers, like this computer as a device; setups in layers, like drivers, one setup can reference another setup as base; negative requirements; ranges in setup presets (234)"; on the plan: "Push, PR, and start the decision"), steps 1 to 6 built, limiting not · Builds on [048](048-setups.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md), [149](149-a-driver-is-hardware-plus-a-stack-of-layers.md), [156](156-a-tier-is-its-first-sub-page-a-setups-devices-routes-and-settings.md) and [167](167-this-computer-is-the-first-device.md); amends 048

## Context

The Setups view drew the current setup in one long column and listed the saved ones beneath it, with nothing saying which of them is plugged in now.
The current setup had no page: it could not be opened in the tiers every saved setup has, and saving it was a form of its own.
Two setups that share most of their cabling (the studio, the studio on headphones) were two copies, each changed by hand.
A setup could say only what it needs, never what must not be there (the monitors while on headphones, a loop through the mixer), and #234 asked for the values a setup keeps its devices in.

## Decision

1. **The Setups view is a table of setups** (`PageTable`), its columns a provider's like any table's: Base, Matches (plugged in now, matches, partly here, something in the way, not here), Here (`2 of 3`), Devices, Routes, Away and In the way. The current setup is its first row, then those that match, partly, those something stands against, and the rest; the tree lists them in the same order (`matchOf`, `byMatch`).
2. **The current setup is a setup page the app draws**, `#/setups/now`, as this computer is `#/devices/computer` (167): the same tiers as any, a row in the tree. Its first change keeps it as a setup of its own, under a title asked for, with that change, in one Undo, and goes on there on the same tier (`editPage`'s drawn pages, `drawsPage`); **Keep as a setup…** in its head does the same with no change. Its clock and its patch stay the app's own, changed live; what its checks find is what is plugged in.
3. **A setup may be a layer on another**, its `base`: everything the base says, then its own over it, as a driver is its layers over its hardware (149). Each key folds by one rule (`SETUP_FOLD`): `devices`, `routes`, `patch`, `controls`, `absent` and `ranges` gathered by their key, `places`, `modes` and `loads` by theirs, an upper layer's in the base's place; `clock` the uppermost's. The fold is one function shared with the drivers' layers (`core/layers.ts`, `foldList`). At most 8 setups stand under a page; a loop, a chain deeper and a base that is no setup are named, the rest folded.
4. **A layer writes only what it adds or changes**: a change on a folded setup is written on its own page, less what its base already says the same (`setups.yaml`). A layer adds and replaces, never takes away: a base's route or device is changed in the base, and what must not be there is said with `absent`. A row a base gave says so where it stands (`from Studio`, `FromLayer`), linked to it; the base is chosen on the Overview.
5. **What must be absent** (`absent`): a device that must not be plugged in, or a route that must not be heard; on the Devices tier under its devices. One that is there (a device online, a cable between the route's ends checked through) stands against the setup: its match is `against`, said in the table's In the way.
6. **Ranges** (`ranges`, #234): a device's parameter kept between `min` and `max`, or each parameter two presets both set between their two values (`between`); on Settings › Ranges, each with what its device's state says now. While the app runs on a setup (the loaded one, decision 096), a value outside its range is said once, with its range and the presets it comes from, until it returns (`ranges.svelte.ts`).
7. **Limiting is not built here**; decided and built in [169](169-a-setup-limits-its-ranges.md). As 168 left it, `act: limit` was read and written but only warned: sending a value back into range is a write to a device beyond the decisions that cover it (004), decided on its own first, with #234's bounds (within 100 ms, at most 10 times a second a value, only a parameter its driver documents as settable, only while switched on for that setup) and the feedback case from the setup's routes first.

## Format

`base`, `absent` and `ranges` are optional keys of a setup's page that a reader which doesn't know them passes by, as `clock` and `loads` were added: no format version. Written in [format.md](../format.md#setup).

## Consequences

- A library of setups that share their cabling keeps it once; the table says at a glance which setup is plugged in.
- What stays the current setup's own: its clock and patch are the app's, its checks' scope is what is plugged in, its match is `now` and it comes first; a page of the library named `now` at its root stands in its place.
- Limits named: at most 8 setups under a page (`BASE_DEPTH`).
- Open: the tree could nest a layer under its base; a matching setup could be offered on the current one's page ("This is Studio", Run on it); this computer's drawn page could keep itself on its first change the same way.
