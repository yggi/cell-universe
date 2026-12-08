# 047 · A device's face is data, and a sampler declares its samples

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "do the same for the ep-133, check for generalizations between them. sample uploading and downloading comes to mind").

## Context

Decision 045 gave the Circuit Tracks a face as it stands, but in a Svelte component of its own (`Face.svelte`), and its remote control gave that component a bag of panels (`faces`); the EP-133's face still chose its groups by tabs beside the pads.
The EP-133's code sat beside the Circuit Tracks' folder as three loose files, and its provider declared pull, list, stop and "hear as" for itself, while the Circuit Tracks' declared its own "hear as" again.
Both devices hold samples in numbered slots and take them at a rate of their own, but each said so in its own words: the EP-133 by its read, the Circuit Tracks by its pack files, and nothing said how a sample gets back to either.
ep133-sysex, at v0.3.0 and on its main branch, has its safe tier only: no upload, and no trace of TE's Sample Tool recorded (its `SAFETY.md`, its `docs/protocol/audio-format.md` "Upload requirements: not implemented here, write tier").
The roadmap orders the writes: flow3r first, then the EP-133's upload from the Sample Tool's traces, then the Circuit Tracks' from Components'.

## Decision

**A face is data** (`DeviceFace` in `src/core/devices/device-face.ts`): the choices (tracks, groups), a grid of named areas, and what each holds: idle keys, the buttons that choose, or a part, a webmidi panel by name, `{choice}` in its name for the choice made.
A remote control declares it (`RemoteControl.face`), and one view draws every driver's (`src/app/drivers/DeviceFace.svelte`), every choice's parts kept alive so a track or a group not shown still follows the device.
The choice is the device page's (`src/app/drivers/chosen.svelte.ts`): the face's buttons, a driver's cards and editors, or the device itself (the Circuit Tracks' track notice) make it.
A driver may write the face's screen line (`Screen`): the Circuit Tracks' says the track, its channel and the patch it plays; the EP-133 has none.

**The EP-133 stands as it does** (`src/core/devices/ep-133/`, the guide's §1): the top row with knobs X and Y, then KEYS, FADER and SHIFT, the group buttons A–D in their column choosing the pads beside them, and the right two columns; in its own light grey with X's orange.

**A sampler declares its samples** (`SampleStore` in `src/core/devices/samples.ts`, `Driver.samples`): its slots, how they come into the library and how they go to it, each a route (`link`, this app over MIDI; `file`, a file built or read here; `vendor`, the maker's tool from the library's files) with its standing, and, where the device documents one, how a slot is heard on its own speaker.
What follows from that is written once (`src/app/drivers/samples.ts`, `Samples.svelte`): the slots as last read with each one's pull and play, pull, list and stop for a `link` sampler, the routes in words on its page, "Hear as" and "Save for" on a recording for each sampler.

**One slot is pulled alone** (`ReadOptions.only`): only it is named and pulled, every other slot placed as the last snapshot had it.

**A slot is heard on the EP-133's speaker**: a clean `STAT` of its node, then `PLAYBACK` START of the whole file, clamped inside it, and STOP of the same node, ep133-sysex's safe tier (`audition`, `filePlayback`, verified on OS 2.5.1 there); nothing is written.

**Samples reach the EP-133 through TE's Sample Tool**: a recording is saved as the device takes it (46,875 Hz mono 16-bit, its rendition, decision 010) for the person to drop there; this app sends none until ep133-sysex's write tier replays the Sample Tool's traces (decision 004).

## Why not the others

- **Upload built here now**: ep133-sysex has no write tier and nothing of TE's tool was recorded; a write on a guess is what decision 004 forbids, and the protocol is ep133-sysex's to open, not this app's.
- **A face component per driver**: the Circuit Tracks' and the EP-133's differ only in their areas and colours; a driver's own view stays for what is its own, a screen line.
- **One "samples" capability flag**: a flag can't say that the Circuit Tracks' samples travel in a pack and the EP-133's over MIDI one way and through TE's tool the other; routes can, and the app offers what each route allows.

## Consequences

- Decision 045's `RemoteControl.faces` and the Circuit Tracks' `Face.svelte` are gone; its face is `circuitFace`, its screen `Screen.svelte`.
- The EP-133's provider is gone: its block and actions are every sampler's.
- The app's ruled cells are `.ruled`, no longer `.cells`, which webmidi's panels use for their own rows and which painted them the app's colour.
- `tools/ep-133/e2e.mjs` runs the face, a list, a slot pulled alone, a slot played and stopped and a recording saved for the device against a fake EP-133 in Chromium (by hand, not in verify); that fake is now the driver's model (`src/core/devices/ep-133/model.ts`, decision 112), shared with the driver's tests.
- Not yet: any of it on hardware; a sample sent to either device from here.
