# 172 · A microcell unit brings its own manifest

**Date:** 2026-12-16 · **Status:** accepted, built (the owner, 2026-12-16, choosing "Pull, then read live later" for how microcell's manifests reach this app, then "go ahead with the read live from the unit step") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [157](157-microcell-devices-declare-their-controls.md), [161](161-microcell-firmware-is-flashed-from-here.md) and [171](171-fifth-a-brain-with-its-face-in-its-manifest.md)

## Context

A microcell driver keeps its device's manifest byte for byte (`src/core/devices/microcell/manifests.json`, decision 157) and builds every parameter, its remote control and, for fifth, its face from it.
A unit says its manifest's hash in its hello; until now a unit on other controls (a build of main not yet kept here, a developer's own build) was read with a problem, "its controls may differ", and played by the controls this driver keeps.
The nightly sync from microcell's Pages narrows that gap to a day and a merge, never to nothing.
Every unit can say its manifest itself: SysEx 03 asks it a chunk at a time (192 bytes each, yggi/microcell `docs/control-protocol.md`), checked against the hash its hello said.

## Decision

- **A read asks a unit on other controls for its own manifest**: the hello's hash not this driver's (nor its build of another version's), the unit's manifest read by SysEx 03, taken only when its FNV-1a is the hash said, it parses, and its `device` is this driver's; else the old problem, saying why it wasn't taken. Its read gives it as `DeviceState.manifest`, and its Manifest fact says "its own".
- **Its driver is learned from it** (`Driver.learn`): the same device (its id, ports, jacks, look, identity), its parameters, remote control, face and routes as that manifest declares. A learned driver takes the place of its package's by id (`learnDriver`, `driverOf`) until forgotten; one a driver, so a second unit that brings other controls replaces the first's.
- **Kept in this browser** (`src/app/learned.ts`, `kept.ts`): one manifest a driver, learned again as the app starts, and handed to a read by its hash (`ReadOptions.keptManifest`), so a unit already known isn't asked again. The library's files don't change.
- **A device page is drawn again when a driver is learned** (`devices.learned`).

## Why

- **The unit is the vendor's document of itself** (decision 004): a manifest it says, checked against the hash it says, is as documented as the one kept here at a commit.
- **Read, not guessed**: nothing is written to the unit; the read is the protocol's own.
- **Cheap once**: fifth's 64 kB is about 340 requests, a second or two over USB and about 15 s over DIN (companion's), then kept by hash.
- **Kept here as a cache, not in the library**: what a unit runs is the moment's; the library's pages keep what was read (its firmware, its facts), not a second copy of a document the unit holds.

## Since

- **Looked up on microcell's Pages first** (`manifestOnPages`, `ReadOptions.fetchText`): `next` and the newest eight releases searched for the device's manifest of that hash, fetched and checked as the unit's would be; the unit asked only where none is published or the Pages can't be reached (2026-12-16).
- **Forgotten by hand**: Manage › Driver says a driver was learned and offers _Forget it_; its package's driver again until the next read (2026-12-16).
