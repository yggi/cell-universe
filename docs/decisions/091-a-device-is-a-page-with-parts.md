# 091 · A device is a page with parts

**Date:** 2026-12-07 · **Status:** proposed · Builds on [034](034-the-shell-asks-providers-answer.md), [037](037-a-page-is-its-blocks-a-driver-is-a-provider.md), [072](072-an-item-has-one-face-in-three-sizes.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md) and [087](087-a-devices-history-its-page-by-sides-and-its-documents.md); its hardware round is cell-universe#60

## Context

Decision 087 split a device's page into three sides shown as tabs.
The owner found the split right: "on it for it do it is the right split. each gets a page and an entry under the device in the tree".
They asked that "a parent should not have the same view as the child": either the device's page is its Do, or Do is a page of its own, and so for each thing done with it (a patch editor).
They asked for the things done with a device to be found, grouped ("control; edit patch; create pack; change firmware; backup and restore; manage") and arranged, aligned with the declarative layout, and for pages that are not tables never to scroll.
Then, for the groups: "control (play, mixer, effects) (works only when connected, 'performance tools'); edit (manage sample and voices, create packs, patch editor) (may also work offline, 'prep tools, careful during performance'); manage (backup, restore, change firmware, boot to different mode, factory reset. 'do not do it in front of an audience')".
They could not find the L6max's history: it was behind a tab, with no entry in the tree.

## Decision

1. **A device's page has parts, each a page of its own**, written after its name in the address: `#/devices/<name>/~on`, `~for`, `~do`, and `~do/<id>` for one thing done with it (`route.part`).
2. **The device's own page is its overview**: its card, then a tile for each side at a glance (On it: its slots and when they were known, its last change; For it: its pages and its documents kept; Do: what can be done, by group), then its notes. No tile repeats what its side's page draws.
3. **On it and For it draw their side's blocks** (decision 087's `side`) as panels; For it adds what else relates to the device.
4. **Do is a page of three groups, by when each is safe**: Control (play it, its mixer, its effects: performance tools, while it is connected), Edit (its samples and voices, packs, the patch editor: preparation, offline too, careful while performing) and Manage (backup and restore, firmware, its modes: not in front of an audience); each group says when it is safe, and a group with nothing for this device is left out.
5. **What is done with a device is declared**: a block on the Do side names its group, label, icon and a line of how it stands (`do` on a block) and is a page of its own; an action names its group (`do` on an action) and runs from the Do page; `activitiesHere` and `sidesHere` answer for the shell, the tree and the crumbs alike.
6. **The tree lists the parts under each device**: On it with the pages kept for its slots, For it with the pages for it, Do with each thing that has a page; the crumbs say Devices › the device › Do › the thing; the parts are links under the page's head too (`SideNav`).
7. **A part fills the pane and does not scroll**: its panels scroll within themselves; under 40rem wide it scrolls as a page does.
8. **Firmware is a thing done with every device with a firmware line**: the release known and how, its line, its way back, what it lets the app do, and its maker's page; nothing here writes firmware (decision 004).
9. **A driver names its maker's page for the device** (`support`, its downloads and support), seen at each address on 2026-12-07.
10. **Keep tries in order**: the document fetched into the library, whatever was seen of the maker's server, since a proxy or the network may be what refused; else the document opened to be downloaded and taken in; else, where it won't open, the page listing it or the maker's page.

## Why

- **One view per address** lets the tree, the crumbs and the back button say where the person is, and the parent stays a summary of its children rather than a copy of one.
- **Groups by when they are safe** (on stage, in preparation, never in front of an audience) hold for every device, whatever its driver offers, and tell the person the risk before the tool; a driver adds to a group, it does not invent the arrangement.
- Reading a device into a snapshot and pulling its samples are a backup, so Manage; listing its samples and reading what its synths play are Edit; the MIDI log, a diagnosis, is Manage.
- **Declared, not drawn**: the same declaration places a thing in the Do page, the tree and the crumbs, as decision 037's blocks place a page's body.
- **A page that fits the screen** keeps its controls in reach on a tablet; a long list scrolls in its panel, the page doesn't.

## Consequences

- Restore, a pack sent to a device, firmware changed, a mode booted and a factory reset from here are not yet declared: each comes as its driver's writes are covered (decision 004), in its group.
- A driver's own Do things beyond today's blocks and actions (cell-universe#113) are declared the same way.
- The e2e runs open a device's parts by their addresses.
