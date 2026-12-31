# 212 · A device's page is a layer over its driver: format 17

**Date:** 2026-12-31 · **Status:** proposed · Builds on [144](144-a-driver-is-a-package.md), [207](207-one-graph.md) and [210](210-layer-pages-values-by-address.md)

## Context

What a device is, its jacks, its channels, its parameters and its inside, is said in its driver alone, which is code.
A device without a driver is plain MIDI: one channel, no jacks, no inside, and nowhere to say otherwise.
The owner of a synth knows that channel 1 is "synth1", that its program 1 is "epiano", and that CC 10 from 0 to 25 is "sine", and wants to read those words wherever the device is used.
The names a page did keep (`controls`, decision 027) were read by the MIDI log alone.

## Decision

1. **A device's page says what its owner knows of it**, in four lists: `jacks`, `parts` (its channels), `programs` and `controls`, the last grown from the names the log keeps.

   ```yaml
   kind: device
   title: Attic synth
   driver: midi-device
   jacks:
     - label: MIDI In
       in: midi
     - label: Main out
       out: audio
       channels: 2
   parts:
     - id: synth1
       channel: 1
     - id: drums
       channel: 10
       plays: pads
   programs:
     - part: synth1
       program: 1
       name: epiano
     - part: drums
       program: 1
       name: '808'
   controls:
     - part: synth1
       cc: 10
       name: waveform
       values:
         - name: sine
           from: 0
           to: 25
         - name: square
           from: 26
           to: 50
     - part: synth1
       cc: 42
       name: tone
       when: 1
   ```

2. **The page is laid over its driver as one more layer** (`src/core/devices/said.ts`), so what comes out is a driver like any other, and every view, face, check and agent's tool reads it without knowing where a word came from.
   `driverFor(page)` is the device a page is; `driverOf(id)` stays the driver alone, for a driver named without a page.
   A page that says none of it is its driver, the same object.
3. **It works for every device**, not only one without a driver: a part named "lead" on a Circuit Tracks is called so in its graph, its voices and its Remote, and the driver's facts under it stand.
4. **A device without a driver gets an inside**: its channels, its voices, a mix where several are heard on one jack or a channel has a volume (CC 7), its jacks around them, and what a Thru passes on.
   Its USB jack is derived from the port it is seen on, where the page names none.
5. **A number may mean another thing for another program**: a control with `when` stands while its program plays, and one heard before any program was is given no name.
6. **A value between two named ranges is the number it is**, never the nearest name.
7. **What can't be read is passed by**, an entry at a time, and stays in the page as written.
8. **It is version 17** (the owner's choice over a key added with no version): an app of version 16 that renames a control writes the whole list again and drops `when` and `values`.
   No page changes but the library's own.
9. **Naming a control in the log changes its entry alone** (`controlsWith`), and leaves the others as they are written; its part is written by the id the page gives it, with no channel beside it.

## Consequences

- A device is added by hand, and its page's lists edited, in the app ([decision 213](213-a-device-added-by-hand-and-reached-through-a-cable.md)); as text too.
- The names are read in one place each (`src/core/devices/names.ts` for a message, `src/app/names.svelte.ts` for a page), so the log, the traffic, a setup's graph and controls, a play's live parts, a template and the agent's tools say a channel by its part, a control by its name and a value by its word, on the channels set in this browser.
- A message is named by the same follower that keeps the device's state, so the log and a face can't differ on which program's control it is.
- What the page says is the owner's word, shown as its source; nothing is sent to a device for having been named.
