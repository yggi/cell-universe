# 068 · Where notes are heard, by device

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "audition targets should hold more info and should be split by device (synth 1 and 2 on circuit tracks, ...). ep-133 also offers audition targets, midi channels and groups/pads").

## Context

An audition's targets (decision 052) were a label, an output and a channel, or an instrument of cells': the Circuit Tracks' driver offered its two synths by code of its own, the EP-133 nothing, and a score's view chose a MIDI output by port, apart.
"Play through it" (decision 046) chooses where everything rendered is heard, and no target said so.

## Decision

1. **A driver's remote control declares its voices** (`voices` on `RemoteControl`, `src/core/devices/voices.ts`): each a part on the channel set for it, what it plays (pitches, drums on their keys, or notes passed on to other gear), a line about it, where its notes are documented, and for drums which key a General MIDI drum note plays and its pads.
2. **The Circuit Tracks**: Synth 1 and 2, pitched; its drums, General MIDI's kick, snare or clap, hats and the rest on its four drum notes 60, 62, 64, 65 (Programmer's Reference Guide, p. 11, read); MIDI 1 and 2, passed on.
3. **The EP-133**: each group A–D its pads on the one channel, a drum note at its place from 36 within the group's twelve (MIDI implementation 14.1 and 14.2, read), and its keys mode, pitched.
4. **A target says what it is** (`src/app/targets.svelte.ts`): its label, what it belongs to (a device's title, cells, this browser), how it is heard (sent to a device, rendered by cells, the browser's synth), what it plays, a line about it, its voice; every device online declares its voices' targets (`src/app/device-targets.ts`), sent through the device's guarded sender, notes only (decision 020).
5. **This browser is a target of its own**, last.
6. **One way to play notes through a target** (`playThrough` in `src/app/through.ts`): an instrument of cells' renders, a device's voice is sent the notes on its channel with its drums mapped (`forVoice`), the browser plays them as written; every view that plays a score uses it.
7. **Targets are chosen by device** (`TargetPicker.svelte`, grouped by what they belong to); one rendered or the browser's shows the output it is heard on, chosen there as "Play through it" chooses it; the last chosen for pitches and for drums is kept in this browser.
8. **A device's page auditions on its voices** (the `audition` block), the Circuit Tracks' its own block in its place.

## Why

- **Declared by the driver**, as its parts and controls are (decisions 020 and 064): a new driver's voices are offered with nothing written for it in the app.
- **Drums on their keys**: a drum score written for General MIDI plays a device's kit without being rewritten, and a note the device has no drum for is dropped, not played as a wrong one.
- **Play through it and a target are one choice seen twice**: a rendered target is heard on the output, and the output is shown where the target is chosen.

## Consequences

- `src/core/devices/voices.test.ts`: each device's voices on the channels set, the drums' maps, notes put on a voice.
- Nothing new goes on the wire: notes on the channels a remote control already plays.
