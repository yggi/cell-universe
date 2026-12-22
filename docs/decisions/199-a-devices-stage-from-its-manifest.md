# 199 · A device's stage is read from its manifest

**Date:** 2026-12-22 · **Status:** proposed (step 4 of the owner's "a device is a stage in universe") · Builds on [157](157-microcell-devices-declare-their-controls.md), [172](172-a-microcell-unit-brings-its-own-manifest.md), [196](196-a-device-is-a-stage.md) and [198](198-a-devices-mix-read-from-its-stage.md)

## Context

protocell's stage was put together here: which channels have an instrument from its manifest's controls, the rest from reading its firmware's source.
Another firmware with other parts would have been drawn wrong until this app learned of it, though its controls are read from the unit itself (decision 172).
Its channels' levels were set by CC 7 and could not be read back, so Flow could only say so.

## Decision

1. **The firmware declares its stage** (`stage` in its manifest, yggi/microcell `docs/control-protocol.md`), and this app reads it (`manifestStage`, `src/core/devices/microcell/stage.ts`): its sources and the jacks' streams notes come by, its parts with the controls that choose their program and set their level and pan, what the mix passes and where it is heard.
   It names controls, engines and sources by id and says nothing of how it is drawn.
2. **A unit's own manifest brings its own stage**, as it brings its controls.
3. **A firmware without one keeps the stage it had**: its channels by their programs, each level "by CC 7".
4. **protocell's levels are controls**, one a channel: shown on Flow as they stand, set in its remote control, in a tab of their own.
5. **It gets no Mixer role and no mixer block for them.** A mix names controls its driver lists by name for the MIDI log and scores, and a microcell lists none; sixteen strips for at most four instruments would also say little.

## Consequences

- A microcell device with parts gets its Flow view by declaring it in its firmware, with no change here.
- A stage's manifest key names streams by this app's keys (`usb.midi.in`), which the firmware's documentation says.
- Not run on hardware.

## Follow-ups

- fifth's and ChromaField's stages, declared in their firmware.
- A level set on Flow itself, where its strip stands: built in [200](200-set-at-a-nodes-face.md).
