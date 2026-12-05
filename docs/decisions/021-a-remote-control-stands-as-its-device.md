# 021 · A remote control stands as its device does, and what the face doesn't show sits below it

**Date:** 2026-12-05 · **Status:** proposed (the owner asked on 2026-12-05: "improve the device remote control so the layout matches the actual device (tracks and ep-133, with additional controls below the device layout in expandable summary/detail blocks").

## Context

[Decision 020](020-live-control.md) lets a driver's remote control send its vendor's documented notes, CCs and NRPNs, which change only what is playing.
Its first panels were lists of what can be sent, not the device: a player looked for a knob where it isn't on the hardware.
A vendor's MIDI reaches more than its front panel does (the Circuit Tracks' patch parameters, its drums' and its project's), and some of the front panel MIDI doesn't reach at all (a Save button, a mode key).
webmidi's panels learnt to draw a face (its decision 015, released in v0.15.0): a control's size and tint, tabs at the top or at the left, a control with nothing to send drawn idle.

## Decision

- **The face is laid out as the device stands**, every control where the vendor's guide draws it, each sized and tinted as the hardware: the Circuit Tracks as its User Guide's top view (p. 15), the EP-133 as its guide's §1.
- **A control MIDI doesn't reach is drawn idle** (half strength, inert), so the face is whole; nothing about it is sent.
- **A device's group or track buttons are the face's tabs**: the Circuit Tracks' tracks above (Synth 1, Synth 2, Drums), the EP-133's groups A–D at the left of its pads.
- **What MIDI reaches and the face doesn't show sits below it**, a block each (`RemoteControl.more`, drawn as a closed `details`), its panel built only when it is opened: the Circuit Tracks' two patches (every parameter of its Programmer's Reference pp. 3–8, the twelve mod slots, the eight macros' assignments), its four drums and its project (reverb, delay, master filter, sidechain, mix, FX bypass); the EP-133's vibrato and sustain, and its keys mode.
- **Each parameter is a row of a table** (`src/core/devices/parameter-panel.ts`, `circuit-tracks-parameters.ts`): its name, CC or NRPN, its range on the wire and the guide's default, a section a tab; the table is what is reviewed and tested to the byte.
- **Still decision 020's line:** these edit what is playing; the Circuit Tracks keeps an edit only when its own Save is pressed (User Guide pp. 23, 33, 36), and nothing here presses it.
- **The remote control follows its device**: what the device's input sends moves the controls bound to it (a knob turned there turns here, a pad pressed lights), the closed blocks included, and nothing heard is sent back.
- **It reads what the device holds where the vendor documents a read** (`RemoteControl.recall`): the Circuit Tracks' two current patches by the Current Patch Dump Request (Programmer's Reference p. 14), the read its driver already makes ([decision 013](013-devices.md)), taken in by the panels as if the device had sent each parameter; on opening, on the "Read from the device" button, and 300 ms after a program change heard. Where each parameter stands in the patch's bytes is lifted from namirsab/circuit-tracks-tools (MIT, read, not run); the LFOs' flags are left out.
- **A program change heard or sent is said** on the blocks of its channel until the next read; the Circuit Tracks' patches and projects are chosen above the face, asked first ([decision 022](022-documented-is-done-persistent-is-asked-risky-is-off.md)).
- **The EP-133's knobs X and Y (CC 12, 13)** turn its FX parameter, asked first: the device keeps its FX settings itself (its OS 2.0 notes, read, not run; decision 022).

## Why

- A player who knows the device finds a control where their hands expect it; a face that isn't the device has to be learnt twice.
- Drawing the unreachable controls idle tells the truth about the wire without a gap that suggests the layout is wrong.
- Blocks below keep the face uncluttered and the deep parameters one click away; built on opening, a closed block costs nothing.

## Consequences

- A Circuit Tracks patch knob starts at what the device holds once read; the drums', the project's and the EP-133's start at the guide's default, since nothing documented reads them back, and follow only what the device sends.
- A choice (an oscillator's wave, a mod slot's source) is a knob over its numbers until webmidi has a select control: a follow-up there.
- The buttons' second functions are printed as webtracks.namirsab.dev draws them (seen), not yet checked against the hardware.
- Whether the Circuit Tracks sends its knobs' CCs and its program changes depends on its MIDI settings on the device (its Setup View; which ones, not checked here); the app follows what arrives.
- The faces were drawn from the guides and checked in Chromium against a fake device, not yet against the hardware.
