# 181 · Use in two views, Remote and Setup

**Date:** 2026-12-18 · **Status:** accepted, built (the owner, 2026-12-18: "the use page has two switchable views (like atlas/table for recordings), remote (the face …) and 'setup' (the full-powered audition widget for the devices instruments)"; "go ahead" on step 3 of #339) · Builds on [117](117-a-performances-knobs-on-a-devices-voice.md), [130](130-a-devices-page-its-face-and-roles-its-control-page-its-tools.md), [150](150-this-computers-page.md), [160](160-an-instrument-is-played-on-one-widget-its-audition-a-duet.md) and [179](179-pads-on-the-keyboards-surface.md)

Since [214](214-a-devices-page-is-its-outside-and-play-its-inside.md) the tier is Play, its Setup view and this computer's Keys its first page, beside its Remote.

## Context

A device that is an instrument was played over its overview (decision 130's play panel, an audition since 160), below its graph and its uses (177), while its Use › Remote held its face. Its voices' knobs (117) were reached only in a performance, one added at a time. This computer's keys stood on a Use › Keys of their own (150).

## Decision

1. **A device's Use › Remote has two views**, switched as a recording's views are (`ui/Segmented`): **Remote**, its face as it stands (decision 020), and **Setup**, its voices played in full. Setup is offered only where the device is an instrument; the view chosen is kept per device in this browser (`use-view.<page>`) and has its address, `~control/remote/setup` (`~control/remote/remote` for the face).
2. **Setup is the audition with the voice's knobs**: a tab a voice (a Circuit Tracks' Synth 1, Synth 2, Drums, MIDI 1 and 2), the chosen voice's keys or pads and its auto-play (160), and below them that voice's knobs (117: its driver's sound parameters on its part and the controls learned on its channel), each a slider, a choice a list, sent as turned on the voice's channel as the person's (073), at most one message a knob every 30 ms. Where a knob rests is unknown until turned: it is shown at the factory's value or the middle. Where a driver names the knobs a voice is played by (`DeviceParameter.played`: a Circuit Tracks synth's eight macros, CC 80 to 87), Setup shows those and its patch alone; the rest is the patch's editing (the owner, 2026-12-18: "a circuit tracks audition widget should only hold the 8 macro knobs and switching patches, not all knobs of the patch").
3. **The overview no longer plays a device**: the play block stands on pages that aren't devices (an instrument of cells, a patch); a device's Hear stays in its head.
4. **This computer's Use › Keys is its Setup**: the same panel, the tool labelled Setup, its address `~control/keys` unchanged.

## Why

- **Playing is a use**: the overview says where the device stands and what it offers (177); playing it belongs with its face, one switch away.
- **The face and the full widget are two views of one thing**: the face is the device as it stands, the setup the voices as this app plays them; switching keeps the person on one page.
- **Knobs with the keys**: a voice is heard as its knobs leave it, so they belong beside what plays it.

## Consequences

- The computer as a controller (#339 step 4) routes these keys and pads into a device as a setup's crossing; the processors (step 5) stand between them; a running audition kept in a setup is step 8.
- A knob's value read back from the device (a read of its state) would replace the guess of where it rests; follow-up.
- `tools/device-page/e2e.mjs` holds the views: no play over the overview, Setup chosen and its address, a tab a voice, Synth 2's knob sent on channel 2, the view kept; `tools/seed/e2e.mjs` and `tools/ep-133/e2e.mjs` play from `~control/remote/setup`.
