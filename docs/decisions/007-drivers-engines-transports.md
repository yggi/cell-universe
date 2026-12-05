# 007 · Drivers, engines, transports

**Date:** 2026-12-05 · **Status:** accepted (the owner, in the planning conversation of 2026-12-05), on the planning report: "multiple devices may share a certain synth engine".

## Decision

- **An engine** is a sound model: its parameter schema, its patch codec, perhaps a simulation (DX7-style FM, Novation's Circuit engine, Zoom MS effects, logue units, cells).
- **A driver** is a device model: its slots, capacity, accepted formats, quirks, the engines it hosts, its capabilities.
- **A transport** carries bytes (webmidi's SysEx transport, a file, later serial or USB mass storage).
- **A capability** is a trait a driver implements (`Reference`, `ControlSurface`, `Audition`, `SampleStore`, `PatchBank`, `ProjectStore`, `OpaqueBackup`), each with its tier ([004](004-writes-follow-others-and-need-a-way-back.md)).
- **Per-device code is a driver, never a plugin**: cells has show plugins and plugin-fragments.
- **A driver climbs a ladder**: L0 the MIDI implementation as data, L1 opaque dumps, L2 a structured codec, L3 samples and projects, L4 a simulation; each rung is useful alone.

## Consequences

- An engine written once serves every device that hosts it (the FM-1 and Dexed's patches; the Circuit and the Circuit Tracks).
- The low rungs are data, so a driver can be contributed without code, and tested against recorded traces without the device.
