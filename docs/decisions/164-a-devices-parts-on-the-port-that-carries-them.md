# 164 · A device's parts on the port that carries them, and its light a role

**Date:** 2026-12-13 · **Status:** accepted, built for the microcell family (the owner, 2026-12-13, on the plan "Make ChromaField playable in cell-universe": "go ahead, open the issues", then "go ahead with the implementation"; the preview "Mirror from the unit") · Builds on [020](020-live-control.md), [068](068-where-notes-are-heard-by-device.md), [081](081-a-generic-driver-and-a-devices-ports-told-apart.md), [102](102-a-device-has-roles.md), [106](106-the-matrix-whole-keys-outputs-profiles-and-the-clock-heard-back.md), [157](157-microcell-devices-declare-their-controls.md) and [160](160-an-instrument-is-played-on-one-widget-its-audition-a-duet.md) · cell-universe#299, #300, #302, #303, #304

## Context

The app spoke to a device by one port: the one its driver is found by.
A microcell device is found by its configuration port, where every channel is control and notes do nothing; its music port was a sibling, known as its and never spoken to (decision 081).
So ChromaField had no voice, its matrix end was a port that ignores notes, and the owner could not play it, see it as the light it is, or route a Circuit Tracks' channels to it.
Nothing gave the role `visual` either: the roles came from facts of sound and MIDI alone.

## Decision

- **A sibling port may be where a device's notes are played** (`SiblingPorts.plays`, `playsBy`): a note, its pressure and bend, and a channel's mode (CC 120–127, `isPlayed`) go there; every other message to the port the driver speaks by.
- **A part names the port it is played on** (`ControlPart.port`, a sibling's role): a voice's sender sends all it plays there, a score's controllers too.
- **`devices.play` and `devices.listen` take a port by role**, or `played`; where none is named, a played message goes to the playing port.
- **The patch passes all it sends to a device's playing port, and hears it there** (SoundPal's hands); the matrix's end for the device is that port. No change to the library's format: a route still names the device's page.
- **A driver's `light` is a fact the roles read**: a device that renders light is `visual`; one whose voices only light it, with no audio out, is no synthesizer. The play widget plays a visual device's voices too: playing it is how it is seen.
- **A microcell device's remote control comes from its manifest** (`microcell/remote.ts`): its parts on the configuration port as before, a melody (channel 1) and drums (channel 10) on its music port as its firmware takes them; a face with a button for each engine, its performance controls as knobs (a morph's X and Y one pad) and its keys or pads; every other control folded below by group. Every control is set by its NRPN on the configuration port, not its performance CC on the music port, so its state follows and nothing but notes goes where every channel is content.

- **Its light mirrored on its face** (the owner's choice: "Mirror from the unit"): the face's screen asks a unit with light for its frame (SysEx 50, yggi/microcell#14) on its configuration port, one request at a time and at most ten a second, only while the face is shown and the unit is here, and draws it (`ui/LedGrid`); its model answers a frame of its keys held, not its field's drawing.

## Why

- **By role, not by guess**: a sibling's role is already how a driver says what its other ports are; naming the playing one keeps every other driver as it was.
- **Played messages by kind, the rest by the part**: the callers that only play (a probe's note, a sequence, a pad) need no change, and what sets the device never reaches the music port.
- **NRPN over the performance CCs**: the same control, 14 bits, followed by the device's state and kept in a preset; a CC on the music port would be content on every channel.

## Next

The program editor (cell-universe#301), channels read from a unit, the frames kept out of the MIDI log.
