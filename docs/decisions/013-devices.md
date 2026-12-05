# 013 · Devices: a driver per device model, found by its ports, a device page an instance, what it holds a snapshot, a layout the driver's, a read only by its tier

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05: "include basic device management (autodiscover, add to universe, show online-state, current or last-synced device state) for tracks and ep-133. modular structure, build them as instances/plugins within a general framework"; "snapshot as a bundle with a device", decision 012).

## Context

[Decision 007](007-drivers-engines-transports.md) named the three kinds of code (drivers, engines, transports) and [004](004-writes-follow-others-and-need-a-way-back.md) the tiers a write climbs; no device was spoken to over MIDI.
The owner asked for device management, built as instances within one framework, for the Circuit Tracks and the EP-133 first; "plugin" is cells' word, so per-device code stays a driver.

## Decision

1. **A driver is a device model, as data and a read** (`src/core/devices/driver.ts`): its maker and name, the engines it hosts, its recovery story, its capabilities each with its tier and standing, its MIDI ports' name patterns (each with where it was seen, and the names it leaves out), and an optional `read(link)`.
   A **link** is all a driver gets of the wire: `send`, `request(bytes, fits, ms)` and `pause` (`src/web/midi.ts` builds one over webmidi's SysEx transport); so a driver is pure and tested against a fake.
2. **A device is found by its ports' names** (`discover`): an input and an output of one base name, the operating system's suffixes stripped, paired; a driver's patterns tried most certain first.
3. **A device page is an instance** (`kind: device`, its `driver`, its `port`): added from what was found, matched back to it by driver and port, online while its port is there.
4. **What a device holds is a snapshot**, a bundle with the device and the time (decision 012): its facts, a placement per slot read, and, kept in the library, each thing held that the library lacks by hash, its source a link to the device.
   The device's last snapshot is its last-synced state; nothing is stored of it beyond the snapshots.
5. **A layout is a driver's**: the names of a bundle's slot lists and their sizes (`circuit-tracks/pack`: 64 samples, 128 patches, 64 projects), so the format names a layout and the code that knows it lives with the device.
6. **A read sends only what its tier allows**: the vendor's documented requests (the Circuit Tracks' Current Patch Dump Request, its guide p. 14), or what the vendor's own tool was recorded sending (the EP-133's identity inquiry, a first-party trace); a request nobody documented or recorded is not sent, a third party's reading of one included, until it is run on hardware.

## Why

- **Data first**: a driver's lower rungs (its ports, its capabilities, its sources) are data, so a device is added without code and its facts are reviewed where they are written.
- **A link, not webmidi, in core**: the core stays pure, and a driver's read is tested to the byte against a fake device.
- **Snapshots, not a device state store**: what a device held is a page like any other, linked, diffable, synced, and a backup before any write, as decision 004 asks.

## Consequences

- A new device is a file in `src/core/devices/`, a line in `DRIVERS`, and its facts in [devices.md](../devices.md) with their sources.
- A device that is also an audio interface or a mixer (several inputs and outputs, controlled over MIDI) fits as a device hosting processors; how its routing is kept is open (the setup, a later decision).
