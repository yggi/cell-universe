# 152 · A setup's page in tiers: its devices, its routes and its settings as tables beside the graph

**Date:** 2026-12-12 · **Status:** accepted and built (the owner, 2026-12-12: "Accept and build"); its tiers replaced by [156](156-a-tier-is-its-first-sub-page-a-setups-devices-routes-and-settings.md)'s Devices, Routes and Settings, its tables kept, proposed as mockups (cell-universe#233, from the owner's nag list #229: "a setup's page in three clear parts": its devices, "a table of every device connected, declared or in the setup", showing "the overlap and the gaps", each row "a toggle for whether the device is in the setup"; its routes, "a list of every edge, with the overlap and gaps between what is actual or declared and what the setup holds", "a smart add and remove", "sorted or grouped by kind (MIDI, audio, sync, USB) or by device pair"; its settings, "per device and global, the presets to apply and the captures to verify"; and on the issue, 2026-12-10: "Decision 139 gives this page its order. Its three parts are the setup's three tiers") · Builds on [048](048-setups.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md), [106](106-the-matrix-whole-keys-outputs-profiles-and-the-clock-heard-back.md), [109](109-checks-one-page-of-declared-checks.md), [127](127-a-routes-channels.md), [139](139-three-tiers-device-configuration-and-state.md) and [147](147-a-devices-pages-in-four-tiers.md)

## Context

A setup's page is one long column today (`src/app/blocks/SetupBlock.svelte`): its graph, its USB wires, its routes, its loads, its jacks' modes, its clock, its patch's matrix and the form that adds a route, one under the other.
Decision 139 names a setup's three tiers: its devices are what it is (the Device check), its routes, `patch` and `clock` how it is configured (the Wire check), its `loads` and `controls` the state it is put in (the Interplay check).
Decision 147 gave every device's page Overview, Use, Edit and Manage, a sub-page each from what its driver declares; a setup's page has none of it.
The mockups are drawn with the app's own components (the setup's graph itself, `Table`, `Segmented`, `TabList`) and core's rows (`deviceRows`, `routeRows`, `groupRoutes`, `freeEnds`, `planLoads`, `settingRows`, `src/core/setups/tables.ts`) over the owner's studio: the Circuit Tracks, the EP-133, the MS-70CDR and the L6max, in `tools/mockups/Setup.svelte`, pictured into [152/](152/); what is online, each wire's state, the route found, the captures and the checks' verdicts are illustrative.

## Proposal

1. **A setup's page takes the tiers a device's page has** (147): Overview, Use, Edit and Manage in one row, the open tier's sub-pages after its name, each its own address (`~edit/routes`), every sub-page two taps from the Overview. The tiers are 139's, so each table lands in its tier and carries its tier's check at its head ([st-overview](152/st-overview.png)).
2. **The Overview keeps the graph** as it is (048, 051, 053), the clock's run over its foot (109), and adds a card a table: its overlap and its gaps in a line each, its tier's check last, each opening its sub-page.
3. **Manage › Devices** ([st-devices](152/st-devices.png)): one row a device: each of the setup's, then each online it leaves out, then each other device page. Its columns: in it (a toggle with an Undo, taking its routes, loads, modes and clock part with it as the matrix's does, 106), how it stands (in it and here, in it and away, here and left out, neither), online, whether it has a page, its roles (102), its jacks a route takes. Add device… as the Devices view's (126, #212). Manage › Checks opens today's Checks view on the setup.
4. **Edit › Routes** ([st-routes](152/st-routes.png), [st-pairs](152/st-pairs.png)): one row a route: its state (heard, declared, failed, missing, or found by a check and not on the page), its kind, from and to with their jacks in their own words, its channels (127). Grouped by kind (audio, MIDI, sync, USB) or by the pair it joins, either way round. A device's USB cable is one row, what it carries each way its channels, at its worst wire's state: it is plugged or pulled as a whole. Add offers only the jacks no cable takes, a jack split by channels staying free (127); a found route is added in a tap (today's FoundRoutes); Check and Remove are today's.
5. **Edit's other sub-pages are today's sections, moved and unchanged**: Patch (the matrix, 106, 133), Clock (080), Modes (055, only where a jack of the setup has modes).
6. **Use › Settings** ([st-settings](152/st-settings.png)): one list in apply order: each load as the page lists it, planned against what its device's state knows (074's plan in words), then each capture a check kept to verify against (the setup's routing map, each device's profile, 109). Loads are reordered here, the page's `loads` order being the order they are sent; Load sends them all, asked once, with one Undo. Use's other sub-pages: Controls, the setup's `controls` (129) as a table of their own, and Soundcheck (097).
7. **No format change**: every table is a view of `devices`, `routes`, `loads` and `controls` and of what is plugged in now. The current setup (Setups › Plugged in now) keeps today's one column, since it has no page to hold tiers.

### Where each of today's sections goes

| Today, on one column        | On the page in tiers                                    |
| --------------------------- | ------------------------------------------------------- |
| Graph, its run, Check all   | Overview                                                |
| Over USB, Routes, add form  | Edit › Routes (a device's USB one row)                  |
| Loads                       | Use › Settings, with the captures                       |
| Modes                       | Edit › Modes                                            |
| Clock, its followers        | Edit › Clock                                            |
| Patch (the matrix)          | Edit › Patch                                            |
| Checks…, Soundcheck… (head) | Manage › Checks, Use › Soundcheck (the head's stay)     |
| —                           | Manage › Devices (new), Use › Controls (new as a table) |

## Gaps and improvements found

1. **"Heard" is the visit's alone**: a check's outcome is kept for the session by the wire's key (`setups.checks`), on no page; a kept routing map (109) is the nearest thing, and reading a route's state from it is a step beyond this proposal.
2. **A setting global to the setup is not a load**: its tempo is the clock's (Edit › Clock), its scene the L6max's load; a load with no device would be a format change (stop and ask).
3. **A capture says its page, not when it was kept**: the date is the page's own.
4. **The device toggle on a device with no page** (a name the setup holds that no page has) only takes it out: nothing can be added that has no page.
5. **The Overview's cards are new words for what today's summary line says** (`Setups.svelte`'s count of checked, failed, unverified and absent): the Setups list keeps its line.

## Consequences

- Core: `src/core/setups/tables.ts`, the rows of the three tables and the free jacks (one of the computer's own interfaces' by its page), tested with the owner's studio and the issue's bound (20 devices and 60 routes into rows in under 50 ms).
- The app: a setup's sub-pages are blocks of their own provider (`src/app/contrib/setup-tiers.ts`): Use's `settings` and `controls`, Edit's `routes`, `patch`, `clock` and `modes` (shown where a jack of the setup has modes), Manage's `devices`; `PageView` opens tiers on a setup's page as on a device's; the Overview is the graph, its summary with Run the app on it, and a card a table (`SetupCards.svelte`).
- `SetupBlock` draws one part of itself (`part`: its overview, its clock or its modes) on the page, and the whole one column for the current setup.
- The tables (`src/app/setups/`): `SetupDevices`, `SetupRoutes` (a check's finding listed under the table, the channels chosen in their column, ✓ ✗ and Remove as icons), `SetupSettings` (loads moved earlier or later, `setups.moveLoad`), `SetupControls`; what each reads of the app in one place (`tables.svelte.ts`), each tier's check a line at its head opening Checks (`TierCheck.svelte`).
- Not built as drawn: Manage › Checks and Use › Soundcheck stay the head's actions, not sub-pages; a tier's check says what its table finds and opens the Checks view, its verdict not read from the last run.
- Controls names each control as its device's page, driver or templates do (decision 151's lookup, `midiLog.known`), its CC and channel beside it.
- The setups, soundcheck, clock, seed and Circuit Tracks end-to-end runs reach the sub-pages by their addresses (`~edit/routes`, `~edit/clock`, `~edit/patch`, `~control/settings`).
- Nothing new on the wire; no format change. The mockup's view went once built; its pictures stay in [152/](152/) as the proposal's record.
