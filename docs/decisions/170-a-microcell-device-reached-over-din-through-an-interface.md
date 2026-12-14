# 170 · A microcell device reached over DIN through an interface

**Date:** 2026-12-14 · **Status:** accepted, built (the owner, 2026-12-14, on the proposal "Decompose companion into reusable components": "it can use the midi in port from the midi module … keep http OTA … go ahead with the plan"; its seventh step, a driver for companion from its manifest) · Builds on [053](053-jacks-bundles-and-modes.md), [126](126-a-hardware-family-its-models-and-the-firmware-on-them.md), [157](157-microcell-devices-declare-their-controls.md), [159](159-a-microcell-models-inputs-and-routes.md), [161](161-microcell-firmware-is-flashed-from-here.md) and [164](164-a-devices-parts-on-the-port-that-carries-them.md)

## Context

yggi/microcell's companion (yggi/microcell#17) is an M5Stack AtomS3R between a Novation Launchkey Mini MK4 and the owner's gear: an eight-track sequencer, the keys' transposition, a Cells loop, the SAM2695 on an M5Stack Unit MIDI, the Zoom LiveTrak L6max on one TRS out and other gear on another.
Its USB-C hosts the Launchkey, so it is no computer's USB MIDI device: there is no second cable to be its configuration port, as ChromaField, ChipCell and SoundPal Color have.
It now declares its controls (`devices/companion/src/controls.h`, 213 at pinned NRPNs, no engines, no programs) and speaks the control protocol on the Unit MIDI's DIN in; the unit's DIN out only repeats its in (its Bypass mode), so its replies leave on its Bus C TRS out.
Its firmware is updated over USB or by HTTP on its own Wi-Fi page, never over MIDI.

## Decision

- **Companion is microcell's model 5** (4 held by the touchscreen proposal), built by the same `microcellDriver`: its manifest kept byte for byte at a commit (hash `17adef76`), its jacks (the USB host, the Unit MIDI's DIN in and out and audio, Bus B and Bus C), what passes it (DIN in to DIN out), its look and its model.
- **A microcell model says how it is reached**, `usb` (its two cables by name, its music port a sibling) or `din`: its configuration port a DIN in and its replies a DIN out, through a MIDI interface whose port's name is the interface's. A `din` model has no port patterns; it is found as a MIDI device and claimed by its page, as the Zoom MultiStomp is (decision 126), and read by what it answers.
- **A model without a music port plays nothing from here**: MIDI 1.0's notes and program change removed, its parameters on its configuration port's channel 1 by `parts`, since no remote control declares them.
- **What a manifest lacks, the driver lacks**: no engines, so no program editor; no snapshots, so no snapshot parameter and no store; no updates over MIDI where the firmware takes none (`updates: false`).

## Next, in order

1. Its face from its manifest (tracks, mixer, gear), as decision 164 drew the others'.
2. Its gear profiles read from here rather than built into its firmware (yggi/microcell#16).

## Why

- **The same factory, told how it is reached**: what differs between companion and the others is a cable, not a protocol; a flag keeps one reading of manifests and hellos for all.
- **Found by what it answers**: an interface's port is named by the interface, so a name pattern would claim every interface; the inquiry and the hello are its own.
- **No notes where every message is control**: a note sent to its configuration port is consumed, not played; offering it as a voice would be a guess (decision 004).
