# 214 · A device's page is its outside, and Play its inside

**Date:** 2026-12-31 · **Status:** proposed · Builds on [130](130-a-devices-page-its-face-and-roles-its-control-page-its-tools.md), [196](196-a-device-is-a-stage.md), [207](207-one-graph.md), [212](212-a-device-page-is-a-layer-over-its-driver.md) and [213](213-a-device-added-by-hand-and-reached-through-a-cable.md)

## Context

A device's page showed the same device in five places: its own page's graph switched between Setup and Stage, its Remote between Remote and Voices, and its programs stood on a tab apart.
Its keys were on Voices, its values on the Stage and on its programs' tab, so a synth was played on one page and set on another.
The facts of its port and its firmware stood above its cables, though they are read once and its cables every day.
A device described by hand (decision 212) has no face of its own drawn, so all it has is its graph: what is good for it has to be good for every device.

## Decision

1. **A device's own page is its outside**: the device in the setup the app runs on, its jacks and what each is joined to, then its uses, then its notes.
   Its cables are drawn as a net, the setup's own graph with this device's cables alone, or as a grid, a line a jack.
   On the grid a cable is put on a jack or taken off it, written to the loaded setup with one Undo; without a loaded setup the page shows what is plugged in and offers to make one.
2. **Play is its inside**, the first page of the tier that was called Use: its graph as a net, a grid or a rack, the face of the place pressed under it, and the keys or pads of the part it is of.
   The part the keys play and the place whose face is open follow each other: a synth's tab opens its face, and its row in the graph chooses its tab.
   It takes the place of the Stage view, of Remote's Voices (decision 181) and of this computer's Setup tab, whose addresses lead to it.
3. **Its Remote stays a page beside it**: the device's face as its maker laid it out, or its manifest's.
4. **A program is chosen on the face of what plays it**, warned of what it loses first as before (decision 153), with every program and that warning's setting one press under it.
   The Programs page holds the ones no graph shows, and is gone where there is none.
5. **A value the device never told is said as not known**: a knob without its mark and "–", a choice that reads "not known", never the first choice or the middle.
6. **Net, grid or rack is kept for each device**, in this browser; until one is chosen, an inside of up to 6 features is a net and a larger one a grid.
7. **What it is and runs moves to Manage › Device**: its port, its firmware, its last change, how much is on it and for it, and its roles said.
8. **Keys that write steps are not played as well**: while a channel's steps are recorded on its face (decision 204), the keys under it write too, and no keyboard's keys are played into the audition under it.

## Consequences

- A described device, protocell, the Circuit Tracks and this computer are the same two components, `Outside.svelte` and `Play.svelte` in `src/app/device/`, with nothing drawn for one of them alone.
- Play is there with the device unplugged: its inside is a fact of its driver and its page, its keys say why they can't sound.
- The library's format is unchanged.
- protocell's channel is pressed in its graph by hand: its driver doesn't say yet which of its voices a channel plays.
- The uses keep their table's directions until Edit and Manage are laid out by feature.
- Nothing here was run on hardware.

![A device described by hand: its outside](214/outside.png)

![Its jacks as a grid, a cable put on and taken off](214/jacks.png)

![The Circuit Tracks' Play page](214/play.png)
