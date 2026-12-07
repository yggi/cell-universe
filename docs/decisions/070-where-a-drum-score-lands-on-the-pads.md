# 070 · Where a drum score lands on the pads

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "merged, go ahead with the follow-ups"; the follow-up, from decision 068: the EP-133's pads hold the person's samples, not a General MIDI kit).

## Context

A voice of drums (decision 068) plays a General MIDI drum note on the key its driver places it on: the EP-133's at its place in the octave from 36, the Circuit Tracks' by family on its four drums.
A sampler's pads hold whatever the person loaded, so a kick written for General MIDI can land on a vocal, and nothing said which pad holds what.

## Decision

1. **A voice of drums takes a map** (`DrumMap`, `drumMapped`, `src/core/devices/drums.ts`): for each General MIDI drum, the key of one of its pads, or not played; a drum the map doesn't name lands as its driver places it.
2. **The map is the person's for one device, kept in this browser** (`src/app/drivers/drums.svelte.ts`), by the device page's name and the voice's id, as its channels are (`channels.ts`); every target of the device's voices plays through it (`device-targets.ts`), so an audition, a performance and the agent's all land the same.
3. **A driver may read what its pads hold** (`pads` on `Driver`): by voice, each pad's key, what is printed on it, the slot it plays and that slot's name; a read that writes nothing.
4. **The EP-133's** (`readEp133Pads`): the project it is on from `/projects`' document (ep133-sysex v0.3.0 `readDeviceState`), each of the four groups' twelve pads' documents for the slot each plays (`readGroup`, its `sym`), then each slot's for its name; METADATA GET alone, the safe tier (ep133-sysex `SAFETY.md`), run against ep133-sysex's FakeDevice only.
5. **What was read is kept in this browser** with what it was read from (`project 3`), so the pads are named while the device is away.
6. **A map is guessed from the pads' sounds** (`guessDrums`): each drum on the first pad whose sound's name says it (`BD 909` a kick), the most particular words first (`Hi Tom` the high tom's before any tom's), a hat said to be open never a closed one; drums no name says are left as placed.
7. **A device's page sets it** (the `drums` block, `src/app/drivers/Drums.svelte`): its voices of drums chosen, each drum's pad chosen from a list naming what each holds, the pads read, the map guessed or put back as placed, and each drum heard where it lands, a note as the remote control plays (decision 020).

## Why

- **In this browser, not the library**: which pad holds a kick is a fact of one device's project today, changed on the device by hand; it is the machine's setting (decision 050), as the channels are, and no format changes.
- **Read, not asked**: the device knows what its pads play, and naming them by their sounds is what lets a person, or a guess, choose.
- **A map over the driver's placement**: a drum not named still lands somewhere sensible, so a map can be one line.

## Why not the others

- **A kit page in the library** (pads to sounds): the pads change with the project on the device, which the library doesn't follow; a kit of the person's own is a bundle's, once a project is backed up.
- **Rewriting a score for a device**: a score stays as written and plays on every device.

## Consequences

- `src/core/devices/drums.test.ts`: a map over the placement, a kept map cleaned, a map guessed from names.
- `src/core/devices/ep-133/ep-133.test.ts`: the pads of project 2 read from a fake, by group, with their slots' names, METADATA alone.
- `tools/ep-133/e2e.mjs`: the pads read, the map guessed, a kick heard on its pad, an open hat not played, kept across a reload.
- Nothing new goes on the wire to a device but METADATA GET, the safe tier's read, and notes on the channels a remote control already plays.
