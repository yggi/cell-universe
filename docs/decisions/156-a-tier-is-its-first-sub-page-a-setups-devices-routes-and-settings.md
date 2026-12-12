# 156 · A tier is its first sub-page; a setup's tiers its Devices, Routes and Settings, its Overview a Flow or a Table

**Date:** 2026-12-12 · **Status:** accepted and built (the owner, 2026-12-12, on the plan, its rules and its mockups: "push and open a draft PR and the flow view issue, then continue with the implementation"), asked for in the owner's words: "avoid pages in the tree that have the same view as their parent, e.g devices-x-use-remote. that entry is devices-x-use itself, drop the remote child. same for edit and manage. also, no 'remote' in the tab; its just the page for Use. show the name of the 'unfolded' main-tab (use, edit, manage) besides its icon"; setups "should have a deeper tree structure", "should not use the top-level use-edit-manage tiers, but the Devices-Routes-Settings system"; "the setup-overview should allow switching between Flow and Table view, like a samples folder allows for atlas and table"; "table is based on the list of devices, each with summary and details for its routes and settings"; the flow view's improvements "separate issue" (#282) · Builds on [134](134-a-compact-page-head-its-tiers-and-a-face-full-screen.md), [135](135-a-pages-head-its-cards-and-actions-shared.md), [147](147-a-devices-pages-in-four-tiers.md) and [152](152-a-setups-page-in-tiers-its-devices-routes-and-settings-as-tables.md), whose tiers on a setup's page it replaces

## Context

Decision 147 gave a device's page Overview, Use, Edit and Manage, each tier opening on its first sub-page; the tree listed that first sub-page again under its tier (Use › Remote, Edit › General, Manage › Device), and the tabs named it beside the tier's icon, so one view had two rows, two names and two addresses.
Decision 152 put the same Use, Edit and Manage on a setup's page; a setup's own nouns are what it is made of (its devices, its routes, its settings), and its page had no rows in the tree.
The plan and its mockups were drawn at a tablet held sideways (1280 × 800, the tree a quarter of it), with the app's own tree, head, tables and switch; this page keeps the pictures of what was built, at that size ([156/](156/)).

## Rules (for every page with tiers)

1. **One view, one place.** A page whose view is its parent's is no row of the tree and no tab of its own: a tier is its first sub-page, at the tier's own address.
2. **The tree mirrors the tabs**: the same pages, in the same order, with the same words; under a page its tiers, under a tier its other sub-pages and the pages kept for it, never deeper.
3. **A tier is a word where it is open, an icon where it is folded** (its name in its title); sub-pages are words.
4. **A tier of one sub-page has nothing under it**: no rows, nothing after its name.
5. **A tier names what is in it, never a tool**; each kind its own nouns: a device's by when it is safe (Use, Edit, Manage), a setup's by what it is made of (Devices, Routes, Settings).
6. **A collection's overview offers its views as one switch** at the end of the row of tiers (a folder's Atlas or Table, a setup's Flow or Table), kept per page.
7. **A table's row says its summary on a line, its details folded under it**, drawn as the page the row leads to draws them, and a link there.
8. **A picture of the whole** (a device's face, a setup's graph) takes the room under the tabs.
9. **Every earlier address keeps working**, redirected where it went.
10. **The tablet held sideways is the reference.**

## Decision

1. **A device's tier is its first sub-page** ([device-use](156/device-use.png), [device-edit](156/device-edit.png)): `~control/remote` is `~control`, `~edit/general` is `~edit`, `~manage/driver` is `~manage` (redirected, `movedTier`; a link made with `addressOf`). The open tier's tab draws its icon and its name ("▶ Use"), then its other sub-pages; the tree lists those under the tier, and the pages made or kept for the device (which stood under General) under Edit. Which sub-page is first is its driver's, as in 147: with the device away the Circuit Tracks has no Remote, and Use is Patches. This computer's page is a device's and follows it.
2. **A setup's tiers are Devices, Routes and Settings** (`src/app/setups/tiers.ts`, `SetupNav`, `SetupTier`), each a branch of the tree under the setup (rules 2, 5):
   - **Devices**: 152's devices table (in it as a toggle, how it stands, online, its page, roles, jacks used, Add device…); then a sub-page a device of it, **that device in this setup** ([setup-device](156/setup-device.png)): how it stands, the routes that touch it, what it loads in the order applied, the controls bound from it, its own page a link.
   - **Routes**: 152's routes table ([setup-routes](156/setup-routes.png)); then **Patch** and **Clock**, moved unchanged.
   - **Settings**: 152's loads in apply order and what is checked by hand; then **Controls** and **Modes** (where a jack of it has modes), moved unchanged.
   - Addresses: `manage/devices` → `devices`, `edit/routes` → `routes`, `edit/patch` → `routes/patch`, `edit/clock` → `routes/clock`, `edit/modes` → `settings/modes`, `control/settings` → `settings`, `control/controls` → `settings/controls` (`movedSetupTier`).
3. **A setup's Overview is a Flow or a Table** (rule 6), kept per setup in this browser (`overview.svelte.ts`): Flow today's graph with its line of states and Check all; Table ([setup-table](156/setup-table.png)) a device of it a row, its look, roles and how it stands, its routes and settings counted, a failed or missing route said; unfolded, its routes and settings as its own sub-page draws them (`SetupDeviceDetails`, rule 7) and a link there. 152's cards go: the Table says more. What the Flow should show (a USB cable's streams, a wire's activity, settings as nodes, a device's internal routing) is #282.
4. **Core**: a device's share of the tables, `ofDevice` and `touches` (`src/core/setups/tables.ts`): the routes at either end of it or through its interface's port, its loads. No format change.

## Not done

1. The current setup (Setups › Plugged in now) keeps its one column: it has no page to hold tiers (as in 152).
2. Devices and the Overview's Table both list the setup's devices, the first who is in it, the second what each does there; folded into one if they read the same in use.
3. The ui layer's `Table` has no rows that fold: the Overview's Table draws its own rows; a `details` snippet on `Table` would serve both.
