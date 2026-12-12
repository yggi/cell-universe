# 130 · A device's page: its face and its roles; its control page: its tools

**Date:** 2026-12-09 · **Status:** accepted (the owner, 2026-12-09: "very good. proposal accepted"), proposed as mockups (the owner, 2026-12-09: "the main page of a device build around its (simple) face, and its roles, with provided quick actions per role (suggest two for each role, existing or new). a devices control page as its (extended, if there is more) face and tools per role. instrument-devices can be played like instrument-pages. circuit tracks lists all its patches to load on its control page. we might split control pages per role into tabbed views or sub-pages"; "align the instrument pages across cells instruments and circuit tracks patches even more. generalize the overview-table of the tracks (with category etc.) for all instruments, make it smaller, consolidate it with the master page layout, heading, tag/stats bar, actions bar, ... as a consistent and clean page-head layout. possibly general enough to share it with the reworked device pages") · Builds on [047](047-a-face-as-data-and-samplers-declared.md), [072](072-an-item-has-one-face-in-three-sizes.md), [085](085-a-devices-look-and-the-app-at-a-glance.md), [091](091-a-device-is-a-page-with-parts.md), [102](102-a-device-has-roles.md), [122](122-an-instrument-is-played-from-its-page.md) and [123](123-an-instrument-plays-once-its-preconditions-hold.md)

## Context

A device's page (091) is an overview of three tiles (On it, For it, Do) under its card; what it does is grouped by when it is safe, its face is behind Do › Remote control, and its roles (102) are shown on the device probe alone.
An instrument's page draws a head (`ViewHead` and `PageHead`), then for a Circuit Tracks patch a table of Name, Category, Genre and Size that repeats the head, then its play panel, then its editor; a cells instrument's the same head, its keys and its knobs.
The mockups are drawn with the app's own components (`src/ui/`, `DeviceIcon`, `DeviceFace`, `Strips`, `PatchEditor`, webmidi's `Keys`) and the drivers' data, at `/tools/mockups/` of the dev server (`tools/mockups/`, pictured by `node tools/mockups/shots.mjs` into [130/](130/)); nothing in the app draws them yet.

## Proposal

1. **One page head for every page** (`tools/mockups/Head.svelte`): its picture small at the left (a device's look, an instrument's device or its glyph), its title and its actions on one line; then one line of what it is, its kind, its facts (072's briefs), its roles or category as chips and its tags, with how it stands at its end (plugged in, loaded, plays here); then its parts as tabs where it has parts.
   It replaces `ViewHead` + `PageHead` + `SideNav` and a patch's facts table.
2. **A device's main page is its simple face and its roles** ([ct-main](130/ct-main.png), [ep-main](130/ep-main.png), [l6-main](130/l6-main.png), [nts-main](130/nts-main.png)): at the left its look large (085) with its port, its firmware and when it was last read, and an instrument's keys under it, its voice chosen; at the right a card for each role, why it is held (the driver's fact, or the person's word dashed), and two quick actions, each marked Control, Edit or Manage by when it is safe (091); a line of its last change and its sides counted in place of the three tiles.
3. **Its parts: Overview, Control, On it, For it, Manage**: Control takes 091's Control and Edit groups, Manage its Manage group (firmware, Read, the probe, the MIDI log, backups), each its own address.
4. **Its control page is its extended face and its tools** ([ct-face](130/ct-face.png), [ep-control](130/ep-control.png), [l6-control](130/l6-control.png), [nts-control](130/nts-control.png)): a tab a tool, each its own address (`~control/<tool>`), the roles it serves beside the tabs; the face (047) first where the device has one, else the tool of its first role (the L6max's strips).
5. **The Circuit Tracks' Patches tab lists every patch for it** ([ct-patches](130/ct-patches.png)): a row a patch page, its category and tags, loaded into Synth 1 or Synth 2 in a tap (the working memory's load, kept first as now); beside them a lane a synth, what it plays, Revert, Keep, Edit and its keys.
6. **A device that is an instrument is played as an instrument's page is**: its voices are playables (123), keys on the voice chosen once MIDI is open, it is plugged in and the allowance lets notes through.
7. **One layout for every instrument** ([ins-ct](130/ins-ct.png), [ins-ct-unloaded](130/ins-ct-unloaded.png), [ins-cells](130/ins-cells.png)): the head (a patch's category, genre and size in its line), then the play strip (what stands in the way with its fix, else its keys and auto-play), then its knobs (a cells instrument's optional parameters; a patch's eight macros, what the device's own knobs turn), then its editor folded (cells' text; the patch editor's six tabs).

### Two quick actions a role

Solid is built and on the device's page now; elsewhere is built but reached from another view; new is not built.

| Device         | Role        | Quick actions                                                                                |
| -------------- | ----------- | -------------------------------------------------------------------------------------------- |
| Circuit Tracks | synthesizer | Play Synth 1 (new), Load a patch (elsewhere: a patch's page)                                 |
|                | sampler     | Audition (built), Compose a pack (built)                                                     |
|                | sequencer   | Start · Stop (elsewhere: the graph's foot), Lead its clock (elsewhere: 095)                  |
|                | effect      | Play through it (built), Reverb · delay (new)                                                |
|                | mixer       | Track levels (new), Mute a track (new)                                                       |
|                | control     | Learn a knob (elsewhere: 129), MIDI log (built)                                              |
| EP-133         | sampler     | Play a pad (built), Pull samples (built)                                                     |
|                | sequencer   | Start · Stop (elsewhere), Lead its clock (elsewhere)                                         |
|                | effect      | Play through it (built, once its passage is declared), Its FX (new)                          |
|                | interface   | Record from it (built), Hear its USB audio (elsewhere: Checks)                               |
|                | control     | Learn a knob (elsewhere), MIDI log (built)                                                   |
| L6max          | effect      | EFX type · send (built, in its mixer), Play through it (built, once its passage is declared) |
|                | mixer       | Mixer (built), Recall a scene (built)                                                        |
|                | interface   | Record its channels (built), What this computer hears (elsewhere: Checks)                    |
|                | recorder    | Import from its card (elsewhere: Import), Arm · record (new, undocumented: 004)              |
|                | control     | Learn a knob (elsewhere), MIDI log (built)                                                   |
| NTS-1 mkII     | synthesizer | Play it (new), Audition (built)                                                              |
|                | sequencer   | Arp on · off (elsewhere: its face), Lead its clock (elsewhere)                               |
|                | effect      | Play through it (built), Mod · delay · reverb (elsewhere: its face)                          |
|                | control     | Learn a knob (elsewhere), MIDI log (built)                                                   |

## Gaps and improvements found

1. **Roles are not on a device's page** (102's consequences): `rolesOf` is pure and ready; the page needs the probe's roles and the person's `roles:` read beside the driver's.
2. **An action names its Do group, not its role**: a `role` beside `do` on an action and a block would let a role's card find its actions, and the Control page's tabs name their roles.
3. **A device's voice is no playable**: `playables` are per page (123); a device's voices (068) need one each, `loadableReadiness` without its load line.
4. **No query lists the patches for a device**: a patch page is found by its engine `circuit`, not linked to the device; a `for` link written when a patch is kept from a synth, or a driver's kind of page, would list them.
5. **Which patch a synth plays is known for the visit alone** (`memory.item`): after a reload a row can't say a synth plays it until the synths are read and matched by their bytes.
6. **A patch's genre is in its bytes, not its page**: a column, and so the head's line, needs it in the frontmatter as `category` is.
7. **A macro's position is sent live only** (CC 80–87, no byte in the patch): a knob on a patch's page is heard, not kept; its kept value would be a page's (as a cells knob's is not either, 122).
8. **Driver facts the roles lack** (102 §4): the Circuit Tracks' mix of its eight tracks, the EP-133's and the L6max's input passages through their effects, the L6max's recording; until then the person says them.
9. **The face's settings sit above it**: the channel and program selects of today's remote control push the face down; they belong in a popover from the face, so the Control page doesn't scroll (091 §7).
10. **The ui layer lacks a head, a role card and a stats line**: `Head.svelte` and the role card are app-local in the mockups; the head's look (its line of kind, facts, chips and status) is a cell-ui component in waiting (061), its actions bar the app's.
11. **`DeviceIcon` is a picture, not a control**: the main page's face could take a tap on a knob or a pad to its tool on the Control page.

## Consequences

- Built with the proposal: a loaded patch's Reset sends what its sliders go back to, field by field, to the synth that plays it, as each edit is sent (`PatchPage.svelte`, checked in `tools/circuit-tracks/e2e.mjs`); the patch page's Name · Category · Genre · Size table is gone, its genre and size beside the name and category it edits.
- It moves 091's Do side into Control and Manage, and the tree's Do entries with it; the parts' addresses change (`~do/<id>` to `~control/<tool>` and `~manage/<id>`), the old ones led to the new.
- Built after: roles on a device's page, its cards each with two quick actions ranked by the roles an action or block names (`roles` beside `do`), gaps 1 and 2 (`DeviceOverview.svelte`, `src/app/contrib/index.ts`).
- Built after: the parts Overview, Control, On it, For it and Manage, Control a tab a tool naming its roles (`ControlPage.svelte`), the old `~do` addresses led to their new part (`movedPart`).
- Built after: one page head for items and devices (`src/app/item/PageHead.svelte`), its picture, kind, facts, roles, tags and how it stands.
- Built after: a device's voice played from its page, a voice chosen, its keys on that voice's channel, gap 3 (`src/app/device/play.svelte.ts`, checked in `tools/ep-133/e2e.mjs`).
- Built after: the Circuit Tracks' Patches tool, every patch page by its engine loaded into a synth from its row, gap 4 (`Patches.svelte`, checked in `tools/circuit-tracks/e2e.mjs`); no link to a device was needed, a patch fitting any Circuit Tracks.
- Built after: the remote control's channel and program selects in a popover above the face, gap 9 (`RemoteControl.svelte`).
- Built after: gap 8's driver facts, the Circuit Tracks' mix, the EP-133's and L6max's effects and the L6max's recorder ([141](141-a-devices-mix-effects-and-recorder-are-driver-facts.md), #221).
- Left: gaps 5, 6 and 7 in cell-universe#220 (6 a format change, waiting on the owner), gap 10 in #222, gap 11 on #113.
- Its parts' row and head made compact by [134](134-a-compact-page-head-its-tiers-and-a-face-full-screen.md): Edit a part again, one row of tabs, the head one row; gap 6 built there, gap 10 in part (`Fit`).
- The mockup tool stays for later proposals (`.claude/skills/mockups/SKILL.md`); these mockups go once their pages are built.
