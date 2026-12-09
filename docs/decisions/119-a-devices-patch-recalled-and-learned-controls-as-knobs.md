# 119 · A device's patch recalled as a performance starts, and learned controls as knobs

**Date:** 2026-12-09 · **Status:** accepted, built ([#157](https://github.com/yggi/cell-universe/issues/157)'s second rung, epic [#160](https://github.com/yggi/cell-universe/issues/160); the owner, 2026-12-09: "go for the rest of 157") · Builds on [022](022-documented-is-done-persistent-is-asked-risky-is-off.md), [027](027-the-wire-logged-traced-and-named.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md) and [117](117-a-performances-knobs-on-a-devices-voice.md)

## Context

Decision 117 gave a device's voice its driver's knobs over a range; a patch, a program change that recalls the device's own sound, was left out, and a device no driver covers had no knobs.
#157 asks for the device's patch recalled at the start, asked first as a change that loses something is (decisions 022 and 073), and for the person's learned controls on a device the driver does not cover.

## Decision

1. **A choice is a knob picked, not swept**: a driver's sound parameter of a choice on the voice's part (a patch a program change recalls, an oscillator's type by CC) is offered with the knobs, shown as a picker of its choices (`deviceKnobs`, `src/core/perform/device-knobs.ts`).
2. **A choice is kept as the device labels it**, in the voicing's `chosen`, a number where the label is one (`synth2_patch: 6`, the Circuit Tracks' patch 6), else its words; one left out is left as the device has it (`Voicing.chosen`, `choiceValue`). The owner, 2026-12-09: "do the format change, numbers read much better", over a share of the choices in `knobs` (patch 6 as 0.079), which kept the format but read as nothing.
3. **A patch comes first**: offered first, and sent first, since a recall sets every other parameter of its part; the knobs go over it (`knobMessages`).
4. **As a performance starts, each device voice's patch and knobs are sent before anything plays**, judged by their greatest impact and asked where the person's allowance says (decision 073, `devices.allows`), once a visit for a device and an impact; one not sent is said, and the performance plays on with the sound the device has.
5. **A control learned on a device's page is a knob of its voice on that control's channel**: a controller or an NRPN, swept 0 to 127 (an NRPN by Data Entry's coarse half), named as the person named it, keyed `learned_` and its address (`learnedKnobs`); a driver's parameter at the same address keeps its place; a device no driver covers, on the generic driver's voice ([decision 081](081-a-generic-driver-and-a-devices-ports-told-apart.md)), has knobs this way.
6. **A learned control's impact is the person's** (decision 073): experimental unless they said otherwise, so it is asked before it is first sent.
7. **A controller learned onto a knob (decision 115) sweeps ranges only**: a choice is picked by hand.

## Consequences

- `chosen` is a key of a performance's `parameters`, which a reader keeps without reading (as decision 105's `knobs` are), so the format stays version 7; a version 7 app from before it drops a voice's `chosen` when it saves the performance again, and plays it with the device's own patch.
- A patch kept as a share in `knobs` while that was the form (a day, 2026-12-09) is passed over, and the device plays its own patch until one is picked again.

- The seed's end-to-end run picks Synth 2's patch 6 on a fake Circuit Tracks and sees program change 5 on channel 2; played, the voice's first messages are that program change, then its knob's CC.
- A Circuit Tracks patch is sent without asking by default (decision 073's amendment); a project, on channel 16, is no voice's part, so no performance recalls it.
- A cells part's own control and program changes still wait on yggi/cells#1042; this is the app's path, for a score's part on a device's voice.
