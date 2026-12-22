# 142 · A device's mix, its effects and its recorder are driver facts

**Date:** 2026-12-12 · **Status:** accepted (cell-universe#221; 102 §4 and 130's gap 8 owed them) and built · Builds on [053](053-jacks-bundles-and-modes.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md), [099](099-the-probe-maps-a-setups-routing-through-its-mixer.md) and [102](102-a-device-has-roles.md)

## Context

102 finds a device's roles from its driver's facts; four of the owner's were the person's alone, because what a device does with audio inside it was no fact a driver could declare.
053's `through` says what passes from a jack in to a jack out, and 099's `mixer` how a probe sets a mixer's strips; neither holds a mix of a device's own tracks, an effect an input passes through, or a recorder onboard.

## Decision

Three driver facts, in `src/core/devices/flows.ts`, each read from its maker's document and naming its page:

- **`mix`:** a device's own mix, its tracks (a voice by its id, decision 068, or an input by its stream's key and channel) summed to its outputs, each track's level and pan by the control its driver names (`ControlRef`: a part and a name, as `controlsOn` lists it).
- **`effects`:** an effect audio inputs pass through to outputs, by stream keys, each input's send by its control where one is named.
- **`recorder`:** what a device records onboard: onto which jack's medium, how many tracks at once, in what files.

A device with a stage doesn't declare its mix: it is read from the stage ([198](198-a-devices-mix-read-from-its-stage.md)).
They are a firmware's gifts (077's `FeatureGives`), not its hardware's, since a release may change what a device mixes or records; a feature may give them without a capability, as a fact nothing is sent by.
`driverRoles` reads them: a mixer from `mix`, an effect from `effects`, a recorder from `recorder`, beside 102's facts; its roles now come in the roles' order.

The four of #221, read, not run (#60 checks them on hardware):

- **Circuit Tracks, mixer:** eight tracks, Synth 1 and 2, MIDI 1 and 2 (the levels of Inputs 1 and 2), Drum 1 to 4, each a level and a pan, to its outputs and headphones (Novation's User Guide v3, "Mixer", pp. 88-89); the synths' and drums' controls named (Programmer's Reference Guide v3, pp. 11-12), the inputs' left out as its remote control leaves them.
- **EP-133, effect:** the input jack sent to the chosen FX by knob Y in main mode, to its output (TE's guide, 11 effects and 11.8 live input fx); the knob sends no documented message, so no send is named.
- **L6max, effect:** its EFX, each channel's EFX SEND to the internal effect, returned to MASTER L/R (Zoom's operation manual, "Signal flow" pp. 23-24, "Using internal effects" pp. 52-53); each send its `EFX SEND CH n` control.
- **L6max, recorder:** channels 1-8 and the master, 14 tracks at once, 48 kHz 32-bit float WAV, onto its microSD (pp. 23, 87, 156), given by its `sd-card` feature, the capability whose tier says what the app does with them (read, planned).

## Consequences

- `src/core/devices/roles.test.ts` holds every owner's role found from a driver fact, each fact naming a page, each stream it names one of its jacks' and each control one its driver names.
- The L6's EFX and recorder wait on its own manual being read; its jacks and mixer are the L6max's but for counts, so they are a line each once read.
- An effect passage is not yet a `through` a setup's route may take: the EP-133 declares no `through` and passes anything, the L6max's inputs reach its master already; a device whose effect is its only passage will need `passes` to read `effects` too.
- A device page's mix and effects are not drawn; a mixer view of the Circuit Tracks' eight tracks would read `mix` and set each by its controls.
