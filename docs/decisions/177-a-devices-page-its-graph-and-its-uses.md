# 177 · A device's page its graph and its uses, and one way to go large

**Date:** 2026-12-18 · **Status:** accepted, built (the owner, 2026-12-18: "for the split, they hold the graph of just the device, its jacks and the wires connected to it in the setup; and the status grid, as an actual table (use-edit-manage as rows, roles as columns) · full-screen-modal for the graph, one shared mechanism and ui language for all users (recording edit/record, atlas, face, ...) · same highlight/attention mechanism as the home screen, at the device level"; #332's step 2) · Builds on [079](079-a-picture-small-on-its-page-and-large-on-a-tap.md), [091](091-a-device-is-a-page-with-parts.md), [102](102-a-device-has-roles.md), [130](130-a-devices-page-its-face-and-roles-its-control-page-its-tools.md), [134](134-a-compact-page-head-its-tiers-and-a-face-full-screen.md), [174](174-the-home-a-status-grid-its-history-in-the-context.md) and [175](175-attention-declared-once-and-a-pages-story.md)

## Context

The home became where we are and what we have: the setup's diagram beside a status grid, lit by what asks for attention (174, 175).
A device's own page still showed a card per role with two quick actions (130), and nothing of where the device stands in the setup.
Pictures went large three ways: `Expand`'s sheet (079) for the editor, the recorders and a score's roll; the face's own full-screen dialog (134); and nothing at all for the atlas and the setup's diagram.

## Decision

1. **A device's page below its head is two parts side by side** (`ui/Split`), a column once either would be narrower than 19 rem: its graph and its uses.
2. **Its graph is the device in the setup** (`src/app/setups/DeviceGraph.svelte`): the device a plate with its jacks a row each, and the wires of the setup that touch it, each from the device at the other end to the jack it uses; what only sends into it on the left (above, on a pane under 560 px), the rest and its USB cable to this computer on the right (below). The setup is the loaded one where it holds the device, else what is plugged in now. Wires are drawn as the setup's diagram draws them, from one component (`WireRun`); a plate at an other end leads to its page.
3. **Its uses are a table** (`ui/Matrix`): Use, Edit and Manage down its side (091's groups), its roles along its head with why each is held (102), and where they cross what its providers declare for that role in that group, the most its own first, then where the app does it elsewhere; four a cell, then a link to the rest.
4. **Attention at the device's level is the home's** (175): its plate and the plates at its wires' other ends lit as the setup's plates are, a wire on the bright hairline while its moment is said, the latest moment about the device in one line over the table that is always there, and a role's head lit where a condition names it (`Attention.role`: its clock and its transport are the sequencer's).
5. **One way to go large** (`ui/Expand`): a picture touched where it is (`live`: the setup's diagram, a device's graph, the atlas, the face) keeps 079's badge at its corner, now its own button; a picture that is only seen (the editor's strip, a score's roll) stays one button. Every one opens the same sheet, heading, close and Escape; the face's sheet is the whole screen (`whole`), as 134 had it.

## Why

- **The same two questions at the device's scale**: where it stands (its jacks, what they reach, whether it is here) and what it is for (its roles, by when each use is safe), as the home asks them of the whole.
- **A table, not cards**: Use, Edit and Manage are when a thing is safe (091), so rows say that once, and a role's column reads down its whole life; nothing is cut to two.
- **One sheet**: a person learns one badge and one way back, and a component staged for cell-ui carries it.

## Consequences

- 130's role cards are gone; Say its roles stays in the line under the parts.
- A table of six roles is wider than half a pane: it scrolls sideways inside itself, its row heads staying.
- Not lit yet: a role a running arpeggiator or recording would name, until drivers know it (175).
- `tools/device-page/e2e.mjs` holds the page: its graph's jacks and wires, a route added, its table, a moment lit, both large; `tools/circuit-tracks/e2e.mjs` the face's sheet.
