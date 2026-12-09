# 115 · A controller's knob learned onto a performance's

**Date:** 2026-12-08 · **Status:** accepted, built, its keeping replaced by [129](129-a-setups-controls-turn-instruments-knobs.md) ([#155](https://github.com/yggi/cell-universe/issues/155), epic [#160](https://github.com/yggi/cell-universe/issues/160); the owner, 2026-12-08: "go ahead 155 and or 156") · Builds on [027](027-the-wire-logged-traced-and-named.md), [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md) and [114](114-a-performance-played-live-on-cells-shell.md)

## Context

An instrument of cells shows its knobs on each voice of a performance (decision 105), and they turn as it plays live, a ring's depth later (decision 114).
The person wants a controller's knobs to turn them, and MIDI stays out of cells' language: what a control change means is the host's to say.

## Decision

1. **A binding is a control and a knob**: a control change by the port it came in on, its channel (1 to 16) and its number, to a knob of one instrument on the voices of one part (`src/core/perform/learn.ts`).
2. **It is keyed by the part, the instrument and the knob, never a voice's place**, so it survives an edit of the performance, and turns every voice of that part on that instrument.
3. **Learned from the next control change heard** on any input, after the knob's learn button is pressed; a knob has one control and a control one knob, so a new binding lets go of what either had; the button pressed again lets it go.
4. **Kept in this browser by the score it performs** (`performance.knob-bindings`, `src/app/knob-learn.svelte.ts`), not in the performance's page: a controller is this computer's, as a learned control is (decision 027).
5. **A control change turns the knob as the slider does**: the value a share of 127, the knob kept on the performance, heard live in place or by a load on the beat (decision 114), else by playing again once the turns settle.
6. **One turn at a time, ending on the last value**: turns a controller sends faster than they complete are dropped for the latest (`latest`), so a knob moved at 30 Hz for 10 s never has two turns in flight and always ends where the hand left it.
7. **It only listens**, and only while a knob learns or a performance on screen has a binding; nothing goes on the wire.

## Consequences

- The seed's end-to-end run learns CC 74 from a fake Circuit Tracks onto Zelluläre Aktivität's cutoff as it plays live and sweeps it at 30 Hz to 127: the cutoff ends at 1 and the piece is not started again.
- A turn a controller makes is kept on the performance like the slider's, so a sweep's last value is saved with it; the sweep itself is #156's live recording.
- Learning reads control changes alone: a controller's NRPN or 14-bit pair turns nothing yet.
