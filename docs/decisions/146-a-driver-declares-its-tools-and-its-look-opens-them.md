# 146 · A driver declares its tools, and its look opens them

**Date:** 2026-12-12 · **Status:** accepted (the owner, 2026-12-12: "check what is left of 113 after this and wrap it up. looks/faces of not-yet-written drivers ignored") and built · Builds on [085](085-a-devices-look-and-the-app-at-a-glance.md), [091](091-a-device-is-a-page-with-parts.md), [130](130-a-devices-page-its-face-and-roles-its-control-page-its-tools.md) and [144](144-a-driver-is-a-package.md); closes #113

## Context

#113 asked that a driver describe how its device operates, beside how it looks (decision 085).
After decisions 130 and 144, the views were each driver's provider in `src/app/drivers/`, and what a tool is (its label, its group, its roles) was written there and nowhere in core.
So a driver package could not say which tools its page has, a release lacking a feature still showed its tool, a card showed none, and the look's parts led nowhere (130's gap 11).

## Decision

1. **A driver declares its tools in core** (`DeviceTool`, `src/core/devices/tools.ts`):
   - each tool has an id, a label, its Do group (Use, Edit or Manage), an icon by name, the roles it serves, a hint, and whether it needs the device there;
   - a feature's `gives.tools` declares them, so a release without the feature has no tool, and the fold gathers them from every feature;
   - a driver with a remote control has the `remote` tool too (`toolsOf`).
2. **The app maps a tool's id to its view:** a block's `tool` names it.
   - The block fits only where the page's driver declares the tool, and only while the device is there where the tool needs it.
   - Its words, group and roles are the driver's; the block keeps its own `when` for what else it needs.
   - The Circuit Tracks moved first (`remote`, `patches`, `patch-editor`), then the L6max (`mixer`) and the generic remote control (`remote`).
   - A view that no driver's feature gives (an audition over a device's voices, its firmware, its samples) stays the app's.
3. **The tools shown wherever the device is:**
   - a device's card offers its tools as icons in its head, each a link to its part of the page;
   - a pill offers the first.
4. **The look opens them** (130's gap 11):
   - a part of a look may name one tool (`LookPart.tool`), and on the device's page a tap on it opens that tool;
   - the Circuit Tracks' macros open its remote and its pads its patches; the L6max's faders open its mixer; the EP-133's pads, the NTS-1's knobs and keys and the MS-70CDR's knobs and footswitch open their remotes.
5. **A remote control with no face of its own** (the generic driver's) draws the device's look above its panel.
6. **Every package driver has a look**, the MS-70CDR's drawn now after its manual's pictures (pp. 4-5).
   - A look has 12 parts at most (`LOOK_PARTS`).
   - Drivers not written yet (the FM-1, the flow3r badge, cells' instruments) are left out, as the owner said.

## Consequences

- The conformance suite holds each package driver to a look, its tools declared once, and its look's parts opening only those (`toolProblems`).
- The app's test holds every declared tool to a view and every view of a tool to a declaration, so a new driver's tool is unseen until its view is written.
- Addresses are unchanged: a tool's part is still its block's id (`control/ct-patches`).
- Nothing new goes on the wire.
