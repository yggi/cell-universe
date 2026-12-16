# 157 · microcell devices declare their controls

**Date:** 2026-12-12 · **Status:** accepted, its first step built (the owner, 2026-12-12, on the proposal "Chromafield driver and the microcell control protocol": "good analysis. I want it. change engine names to chroma_melody and chroma_rhythm"; "management channel off by default"; "go ahead"; earlier: "a separate webmidi configuration port and a switchable 'channel 16 is management'-option for the main port and physical in is the sweet-spot") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md), [126](126-a-hardware-family-its-models-and-the-firmware-on-them.md), [144](144-a-driver-is-a-package.md), [153](153-a-devices-state-said-checked-by-hand-and-its-program-changed.md) and [155](155-an-engine-a-device-has-or-this-computer-implements.md)

## Context

yggi/microcell is the family's firmware for ESP32 music devices; ChromaField, an LED field that renders MIDI as light, is its second device.
Its controls were declared three times in the firmware (a parameter registry, a WebSocket's JSON, hard-coded CCs on every channel) and nowhere here.
The owner asked for a driver whose controls are declared once, esphome-style, and appear wherever they are needed, with programs for the device and its engines.
Because ChromaField renders every channel as content, a CC from a synth part already moved its knobs, so control had to be kept apart from music.
This app is served over https, so it can't open the device's `ws://`; MIDI is its way to the device.

## Decision

- **The firmware declares each control once** (microcell's `controls.h`): an id, a range, a default, a group, the engine it belongs to, a pinned 14-bit NRPN, whether a preset holds it. Its manifest (JSON) is derived from that table, served at `/api/manifest` and over SysEx, and hashed (FNV-1a).
- **One control protocol, on a configuration port and a management channel** (microcell's `docs/control-protocol.md`): NRPN sets a control (14 bits over its range), Bank Select and Program Change recall a program (bank 0 the device's snapshots, each engine's own bank its presets), SysEx `F0 7D 6D 63 …` says hello and gives the manifest. It is taken on a second USB port ("ChromaField Config"), every channel there, and on a management channel of the music port and DIN, **off by default**.
- **The manifest is the vendor's document** (decision 004): microcell is our own, so a control in its manifest at a commit is a documented one. The driver keeps that manifest byte for byte (`src/core/devices/microcell/manifests.json`, one build a device, each naming its commit and where it was read) and builds every parameter from it; `tools/microcell/manifests.ts` writes that file from the manifests microcell's CI publishes on its Pages, and the nightly workflow `microcell-manifests` opens a pull request when a build of its main changed a device's controls or face (2026-12-16); a unit's hello says its hash, and a different one is a problem on Read. The manifest carries its build's version, so the hash is compared as that build (the hello's version) writes the same table: a `0.0.0-next.N` build of the same controls is known.
- **A family `microcell`** (decision 126), identified by manufacturer 7D, family 1; ChromaField model 1, found by its configuration port, its music port a sibling.
- **ChromaField's engines are `chroma_melody` and `chroma_rhythm`**, registered as engines it holds as a capability (decision 155). Each engine's parameters and its preset go on a channel of their own on the configuration port (melody 2, rhythm 3, the device 1), so a program change follows to the right bank.
- **An NRPN may carry 14 bits** (`fine` on its address): Data Entry's coarse and fine halves; a program change may carry its bank (`bank` on its address), sent as Bank Select before it wherever a program loads (a setup's recall, Use › Programs).

## Next, in order

1. A voice on its music port, so scores play on it, and a remote control drawn from its parameters' groups: built (decision 164).
2. Engine presets kept in the library as preset pages (decision 145) and sent as NRPN: built, the program editor (cell-universe#301): an engine's preset controls read as it holds them (SysEx 12, known as read), a factory preset read (SysEx 22) and set asked once with its Undo, kept, and a kept one loaded after what it overwrites was read (decision 004). Still to come: a snapshot stored on the unit, its slot dumped first.
3. The manifest read from a unit whose hash differs, offered as its parameters.
4. The companion's controls moved to the same table, then a second family model.

## Why

- **Once, not three times**: one table makes the web UI, the protocol and this driver agree by construction; a new control is one line in the firmware and one manifest copied here.
- **A configuration port over CC or SysEx alone**: CCs collide with the music ChromaField shows and run out at 120; SysEx alone needs Chrome's SysEx permission for every knob turn and a parser no controller speaks. NRPN on a channel that is only control is standard MIDI any controller or DAW can send; SysEx stays for what needs words (the manifest, names, dumps).
- **A management channel off by default**: ChromaField shows channel 16 as content too; the configuration port needs no channel, and DIN gets control by the owner's choice.
- **Kept, not fetched**: a manifest at a commit names its source as every other driver fact does, works offline, and is checked against the unit rather than trusted from it.
