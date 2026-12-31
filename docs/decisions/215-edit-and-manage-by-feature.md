# 215 · Edit and Manage by feature, one list under the tabs, the tree and the table

**Date:** 2026-12-31 · **Status:** proposed · Builds on [147](147-a-devices-pages-in-four-tiers.md), [177](177-a-devices-page-its-graph-and-its-uses.md), [212](212-a-device-page-is-a-layer-over-its-driver.md) and [214](214-a-devices-page-is-its-outside-and-play-its-inside.md)

## Context

Edit's sub-pages were named by where a thing was said (General, Names, MIDI, Audio), not by what it changes, so a synth's patches were on Play, its patch editor on Edit, and the names of its programs on a third page.
Its cables stood on Edit › MIDI and Edit › Audio beside its own page, which draws them (decision 214).
Its uses were a table with the tiers down its side and its roles along its head: a Circuit Tracks' two instruments were two narrow columns, and its features' own names were nowhere in it.
The tabs, the tree and the table each worked out the sub-pages by themselves.

## Decision

1. **Edit has three pages, by what each changes**: Voices (what it plays with), Sequences (what it plays of its own) and Controls (what sets it and what it sends).
   A page nothing is there for is left out. A device that makes no sound has its Voices called Library.
2. **A page is made of sections**, each an address (`edit/voices/samples`), and a driver's tool says which page it is a section of (`DeviceTool.page`).
   Voices holds what is on it beside what the library has for it and the names of its programs, then its samples, its drums' map, its patches, patch editor, program editor and slots; Sequences what its driver reads of its sequences; Controls the names of its controls, what is learned and routed, its templates and its pins.
3. **Manage is what it is and how it stands in the setup, in cards**: its facts, the names of its channels and jacks, its driver, the setups that hold it, what it can do.
   Firmware, Settings (what only its own menus set), Probe, History and Engines are pages beside it, and for this computer Audio, MIDI and Library.
4. **Its cables are on its own page alone.**
5. **The table is turned**: Play, Edit and Manage along its head, a feature a row, "What it has".
   The rows are the nodes of its inside in their order (`deviceFeatures`, `src/core/devices/features.ts`), then a role no node shows, then the device itself, which holds what is for none of them.
   A cell links to what is there: a feature's places on Play, the sections of Edit for its roles, its channels on Manage; "–" where there is nothing.
   Where several instruments share a device's roles, the one that plays drums is its sampler.
6. **A place on Play has an address** (`control/play/mixer`): it opens with that place's face under its inside.
7. **The tabs, the tree and an address are read from one list** (`subPagesHere`, `shownAt`, `addressOf`, `src/app/contrib/index.ts`).
   Play and Manage are pages themselves; Edit opens its first.
8. **Every earlier address leads where its content went** (`movedTier`).

## Consequences

- `General.svelte`, `MidiPage.svelte` and `Jacks.svelte` are gone; `Voices.svelte`, `Belongs.svelte` and `HostAudio.svelte` stand in `src/app/device/`.
- Starting and stopping a sequencer stays on Play (Start · stop), apart from the sequences it plays.
- No device is offered a factory reset: no driver knows a documented one, and protocell's manifest has none.
- protocell's pins are a sequencer in its inside, so their row has nothing on Edit though Edit › Controls › Pins sets them; its driver is to say they are a controller.
- The library's format is unchanged, and nothing new is sent to a device.

![The Circuit Tracks' page: what it has, a feature a row](215/what-it-has.png)

![Its Voices, a section each for its samples, patches and patch editor](215/voices.png)

![Its Manage: channels, jacks and what it is](215/manage.png)
