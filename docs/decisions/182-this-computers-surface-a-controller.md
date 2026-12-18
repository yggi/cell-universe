# 182 · This computer's surface a controller

**Date:** 2026-12-18 · **Status:** accepted, built (the owner, 2026-12-18: "this is the controller-role of the computer-device!"; "go ahead, step 4" of #339) · Builds on [027](027-the-wire-logged-traced-and-named.md), [102](102-a-device-has-roles.md), [106](106-the-matrix-whole-keys-outputs-profiles-and-the-clock-heard-back.md), [133](133-a-setups-patch-chains-through-pages-of-cells.md), [178](178-keys-a-cell-ui-keyboard.md) and [179](179-pads-on-the-keyboards-surface.md)

## Context

This computer's page has the `control` role (102), and its keys were crossed to devices by the patch's Keys row (106). But what its keys played took a path of its own: the patch and the chains each kept a hook for it (`patchbay.keys`, `chains.keys`), and the MIDI log and knob learn never heard it.

## Decision

1. **Its surface is its input**: what this computer's keys and pads play (178, 179) comes in through `devices.fromSurface`, and `devices.listen` on this computer's page hears it, as it hears a device's input. MIDI need not be connected for it.
2. **Everything that listens to a controller listens to it the same way**: the patch's crossings (its Keys row), the chains through cells (133), and every tap (`devices.tap`: the MIDI log, knob learn, a port's activity and traffic), which see it as received on a port of its own, `This computer's keys`. Neither the patch nor the chains keeps a path of its own.
3. **Where it goes is unchanged**: the patch decides, as for any controller. Its Use › Setup may still play a voice chosen beside the keys directly, as an audition does.
4. **Measured**: a note struck on the keys reaches the Circuit Tracks through a crossing about 2 to 3 ms after the finger comes down in headless Chromium, under the 10 ms bound #339 set, with no player between.

## Why

- **One controller model**: a Launchkey's keys and this computer's are both a controller's surface, so crossings, chains, the log and knob learn need no special case, and a processor (#339 step 5) takes either the same way.
- **What is played is seen**: the MIDI log shows what the keys play as received, so a person can see why a crossing did or did not sound.

## Consequences

- Knob learn hears the surface but binds only controls; the surface sends no control yet, so nothing is learned from it until a knob or XY surface sends one.
- `tools/clock/e2e.mjs` holds the keys crossed to the Circuit Tracks: the note there within 10 ms of the finger, and two lines of the MIDI log received from `This computer's keys`.
