# 159 · A microcell model's inputs and routes

**Date:** 2026-12-13 · **Status:** accepted, its first step built (the owner, 2026-12-13, on the concept "microcell components and SoundPal Color": "great concept. IDs as proposed, pentatonic, with pressure. with battery"; its plan's fifth step: "read the new manifest sections (inputs, routes), the SoundPal model, and later editing routes from the app") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [022](022-documented-is-done-persistent-is-asked-risky-is-off.md), [126](126-a-hardware-family-its-models-and-the-firmware-on-them.md), [155](155-an-engine-a-device-has-or-this-computer-implements.md) and [157](157-microcell-devices-declare-their-controls.md)

## Context

yggi/microcell grew input modules (touch pads, analog axes, encoders, buttons), a signal layer and a route table that sends each input's signal to a control or to a MIDI message out (yggi/microcell#3, #4).
Its manifest says them when a device has them: `inputs` (each an id, a label and a kind: unipolar, bipolar, gate, relative or pad) and `routes`, the firmware's defaults (a source by the input's id, a target, a channel, a number or a control by id, a range, a curve).
A host reads the live table, which may have been edited, with SysEx 30; sets, stores and resets it with 32, 34 and 35; a route is 12 bytes on the wire.
SoundPal Color (yggi/microcell#6), its first device with inputs, is a handheld: five touch pads, a joystick and an encoder play the chip synth ChipCell has, and go out on USB as notes, pressure, bend and CCs.

## Decision

- **SoundPal Color is microcell's model 3**, built by the same `microcellDriver` as ChromaField and ChipCell: its manifest kept byte for byte at a commit (hash `05e23e5f`), its jacks (USB MIDI both ways, the PDM audio out), its look, its model; its engines `chip_melody` and `chip_rhythm`, ChipCell's, whose controls it shares by the same NRPNs.
- **The manifest's `inputs` and `routes` are read as the vendor's document** (`ManifestInput`, `ManifestRoute`): a route names its source and control by id, as the firmware writes it, and is encoded and decoded to its 12 bytes as `route/decl.h` does (`encodeRoute`, `decodeRoute`); one naming an input or control the manifest lacks reads as null, never as a guess.
- **A model with inputs has its live routes read on Read** (SysEx 30, its parts gathered), once its hello's hash is the one kept here: a fact says how many it holds and whether they are its firmware's or were edited on it. A device without inputs is asked nothing more.
- **Its routes are a capability**: read, done; set, stored and reset from here, planned, asked first (decision 022), the table it overwrites read first (decision 004).

## Next, in order

1. The routes as a tool of the device (its inputs, where each goes), and a route set from it.
2. A voice on its music port, as decision 157's first next step, for all three models.

## Why

- **The routes are what a controller is**: which pad sends which note, which stick sends bend, is the device's MIDI out; reading them is how a setup knows what SoundPal sends without listening.
- **By id, as the firmware writes it**: an input's index is the wire's, an id the manifest's; the same names on both sides keep a route readable after a firmware adds an input at the end.
- **Read once its hash is known**: a route is decoded by the manifest's inputs and controls; another manifest's routes would name the wrong ones.
