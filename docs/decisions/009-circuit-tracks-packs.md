# 009 · Circuit Tracks packs: read and built here, sent through Components until its traffic is recorded

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05, asked for packs imported and split, and packs combined and uploaded; the route follows decision 004)

## Context

A `.circuittrackspack` is a zip of `index.json` (64 projects, 64 samples, 128 patches, each `{name, url}` by slot), WAVs at 48 kHz mono 16-bit, one SysEx file per patch, and projects of 160,780 bytes that play the pack's patches and samples by slot; no checksum (read in spiffomatic64/circuit-tracks-to-og @ 14290fa, Ondrysak/ncstool @ 8d70299, GuinanNo1/RosettaGM @ 7a0edce; [../devices.md](../devices.md)).
Sending a pack: Components does it over a SysEx file protocol that namirsab/circuit-tracks-tools (MIT, @ f064cee) has partly reverse-engineered for projects and patches, not samples; no open tool uploads samples.
The SD card's own layout (`Tracks/…`, patches in "hexbanks") is undocumented, and Novation advises against building it by hand.
The device keeps the pack loaded before a transfer as a backup, and has a bootloader (User Guide v3, p. 108; the Components guide).

## Decision

- **Packs are read and built here**, natively: a pack becomes pages (its samples, patches and projects, and a set holding them in their slots), and a set with slots becomes a pack again (`src/core/circuit/`).
- **A pack is written as Components writes one**: every slot listed, files for the used ones, patches in the 350-byte "Replace Current Patch" form, directories stored.
- **Sending a pack, for now: the built file is loaded into Components.** No write of ours touches the device.
- **Sending a pack from here** is tier 3 of decision 004: once a transfer by Components has been recorded from the owner's device (Components runs in the browser, so its Web MIDI traffic can be captured there), that recording is replayed and becomes the driver's test fixture. The way back is the pack the device keeps, and the bootloader.
- **A single patch to the synth's RAM** (documented, tier 2) may be sent before then, to audition it: it writes no flash.
- **Never by hand on the SD card**, until its layout is documented.

## Consequences

- An EP-133 sample goes into a pack only as a rendition at 48 kHz (decision 006's resampler); the builder refuses anything else and says so.
- A project's slot references break when its pack's samples or patches move: the set keeps the slots, and recomposing a pack with projects warns.
