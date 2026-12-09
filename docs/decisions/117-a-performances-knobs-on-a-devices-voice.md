# 117 · A performance's knobs on a device's voice

**Date:** 2026-12-09 · **Status:** accepted, built ([#157](https://github.com/yggi/cell-universe/issues/157)'s first rung, epic [#160](https://github.com/yggi/cell-universe/issues/160); the owner, 2026-12-09: "you can pin the commit and go ahead") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [068](068-where-notes-are-heard-by-device.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md), [105](105-instruments-of-cells-with-knobs-and-pieces-performed-on-them.md) and [115](115-a-controllers-knob-learned-onto-a-performances.md)

## Context

Decision 105 gave a performance's voices of cells their knobs; a part played on a device (decision 068) had none.
A device's driver already names its parameters and how each is sent (decision 074), and every message to a device passes its actor's allowance (decision 073).
#157 asks for a device's knobs on its voice, a sweep sending at most one message per knob a sixteenth.

## Decision

1. **A device's voice offers its driver's sound parameters as knobs**: those of the `sound` aspect on the voice's part, a range of values, sent by a CC or an NRPN, not recalled by a patch alone; named without the part's own name (`Synth 2 cutoff` on Synth 2 is `cutoff`) (`deviceKnobs`, `src/core/perform/device-knobs.ts`).
2. **A knob is added to a voice one at a time** ("+ knob"), at the parameter's initial value, and taken off again; a device's voice shows only the knobs it holds, so a performance names what it moves.
3. **Its key in the performance is the parameter's id**, its non-word characters `_` (`knobKey`), so a voice's `knobs` keeps its form (`Voicing.knobs`) and the library's format is unchanged.
4. **A turn sends the parameter as its driver says** (`messagesFor`, decision 074) on the voice's channel, through the device's gate (`devices.play`, decision 073); nothing is played again, the device turns it as it plays.
5. **A knob sends at most once a sixteenth at the performance's tempo**, per voice and knob, the last value always sent (`waitFor`, `sixteenthMs`).
6. **A performance's knobs are sent as it starts**, before its first note, so a device plays it as it was kept; one refused by the gate says so and the performance plays on.
7. **A controller's knob learned (decision 115) turns a device's knob** as it turns one of cells'.

## Consequences

- Only what a driver declares is sent (decision 004): a device with no driver, or a parameter its driver does not name, has no knob.
- The seed's end-to-end run puts the band's bassline on a fake Circuit Tracks' Synth 2, adds a knob, turns it eleven times at once, and sees its CC on channel 2 twice: the first turn, then the last a sixteenth later.
- A part of cells on a device's voice is still played by the app's own path; cells' MIDI card with its control changes (yggi/cells#1042) is not used yet.
- Still open on #157: a program change recalling the device's patch at the start (asked first, decisions 022 and 073), and a knob of the person's own learned CC on a device the driver does not cover.
