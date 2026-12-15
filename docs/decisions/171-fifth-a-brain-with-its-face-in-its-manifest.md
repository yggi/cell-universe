# 171 · fifth, a brain with its face in its manifest

**Date:** 2026-12-15 · **Status:** accepted, built (the owner, 2026-12-14, on the plan "fifth: plan for the real firmware": "approved. as suggested. go ahead"; its sixth step, the driver) · Builds on [126](126-a-hardware-family-its-models-and-the-firmware-on-them.md), [157](157-microcell-devices-declare-their-controls.md), [164](164-a-devices-parts-on-the-port-that-carries-them.md) and [170](170-a-microcell-device-reached-over-din-through-an-interface.md)

## Context

yggi/microcell's fifth (yggi/microcell#31 to #39) is an M5Stack Tab5 as the brain of a setup without a computer: companion's engine (its eight tracks, keys, Cells loop and gear) on the P4's first core, a 1280 x 720 touchscreen on the second.
Its screen draws pages declared as data in this app's DeviceFace shape, and its manifest carries them under `layouts.face`, controls bound by their NRPN.
It saves sets to its microSD card, one `microcell-set` JSON file each (yggi/microcell `lib/microcell_core/src/microcell/brain/set.h`).
It is a computer's USB MIDI device on its USB-C, two cables, "fifth" and "fifth Config"; it takes no update over MIDI yet.

## Decision

- **fifth is microcell's model 6**, built by `microcellDriver` and reached by `usb`: its manifest kept byte for byte at a commit (hash `567e2224`, 213 controls, no engines), its jacks, its look, its model; `updates: false`.
- **A model whose manifest has `layouts.face` is played from that face**: read as its vendor's document (`manifestFace`), checked by `faceProblems`, its panels put on the device part's channel; a binding other than NRPN is dropped and named. Its remote control is that face, its every control by group as more, its values read back by SysEx 12.
- **A node type the face uses that webmidi lacks is drawn as a label** saying it lives on the device's screen (fifth's `steps` and `tracks`): nothing is guessed about how it would be played.
- **A set is read here as its firmware writes it** (`readSet`, `setSummary`): its controls as the NRPN messages that would set them (`setMessages`), for a panel to take in; nothing is sent, and its steps and lanes travel by no message yet.

## Next, in order

1. A set's page in the library: the file read from a card or a folder, shown with its summary and its tracks.
2. The device's clock set from here by SysEx, so a set's `saved` is true without the build-time fallback.
3. The Cells loop in a set.

## Why

- **One shape for a face**: the device draws what the app draws; the app reads it as data rather than holding a second copy that would drift.
- **Labels, not guesses**: a step grid on a touchscreen is no webmidi control; a label keeps the page honest (decision 004) until one is.
- **Read before write**: a set is the owner's work; reading it costs nothing, and writing one to a card is a later step with its own way back.
