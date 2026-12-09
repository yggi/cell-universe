# 135 · A page's head, its cards and actions shared, its tiers as icons

**Date:** 2026-12-09 · **Status:** accepted, built (the owner after 134: "avoid the wrapping on the phone and do the rest of 222, make them shared components and check for other places to use them. use icons for control / edit / manage in the tab bar. move on it and for it below edit in the tree. shorten 'remote control' to 'remote'") · Builds on [130](130-a-devices-page-its-face-and-roles-its-control-page-its-tools.md) and [134](134-a-compact-page-head-its-tiers-and-a-face-full-screen.md) · Closes #222

## Context

After 134 a page's head was one row on a tablet, but on a phone its actions still wrapped onto a second line.
#222 asked for the head, a role's card, its rows of actions and the stats under them as shared pieces; 134 moved only `Fit` into the ui layer.
The parts' row spelled out Control, Edit and Manage, and the tree listed On it and For it beside Edit, though they are what Edit works on.

## Decision

1. **The head is the ui layer's** (`src/ui/Head.svelte`): picture, title, label, end, actions and about, compact as one row with the label under it where narrow; its container `cell-ui-head` is what the actions and a page's head measure.
   - The app's `ViewHead` wraps it with what only the app knows: its drop target (decision 038) and the `ActionBar`.
   - Every view's head is drawn by it, so every view has it.
2. **On a phone the head never wraps** (`src/app/ActionBar.svelte`): under 30rem of head, only the primary actions stay in the row and the rest fold into its ⋯ menu, above what was there already.
3. **A card, a row of actions and a line of facts are the ui layer's** (`src/ui/Card.svelte`, `Act.svelte`, `Facts.svelte`).
   - A role's card on a device's page, a group on its Manage page and the mockups' cards are `Card`; their actions `Act`, a link with a chevron or a button, 44 px tall on a touch screen.
   - A device's stats under its cards and a page head's facts are `Facts`.
   - A card's and a pill's facts stay one string, as they are cut with an ellipsis where they run out.
4. **The tiers are their icons** in the parts' row (`src/app/device/SideNav.svelte`, `DO_GROUPS`' `icon`): Control ▶ (play), Edit ✎ (edit), Manage the settings sliders; each named by its label for a screen reader and its title on hover; Overview, On it and For it stay words.
5. **On it and For it are under Edit in the tree** (`src/app/Tree.svelte`), after its tools, where the device has an Edit tier; beside the others where it has none. Their addresses do not change.
6. **The face's tool is "Remote"**, the generic remote and Circuit Tracks' alike.

## Consequences

- On a phone 390 px wide a device's head is one row: its title, Read and ⋯.
- `ViewHead` holds no styles of its own head; theme.css's `.viewhead` rules are the ui `Head`'s.
- The e2e runs find a tier's link by its accessible name, which is its label.
