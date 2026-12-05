# 020 · Live control: a driver's remote control plays its device by the vendor's documented MIDI, and stores nothing

**Date:** 2026-12-05 · **Status:** accepted (the owner asked for it on 2026-12-05: "device remote control with ui in the driver, lift from ko repo for ep-133, custom for circuit tracks", cell-universe#9; and accepted this record on 2026-12-05: "accept 020"). Amended by [decision 022](022-documented-is-done-persistent-is-asked-risky-is-off.md): a program change and a message the device keeps are sent too, asked first.

## Context

[Decision 004](004-writes-follow-others-and-need-a-way-back.md) covers writes: bytes that replace what a device keeps, by four tiers, with a way back and a snapshot first.
A remote control sends something else: notes, control changes and NRPNs that change the sound playing in the device's working memory and keep nothing.
Nothing said whether those may be sent, and from which source.
webmidi's panels (its decisions 005 and 007, `@yggi/webmidi/panels` at v0.13.0) make a panel data, played by a pure runtime and drawn by its Svelte views.

## Decision

- **Live messages are the vendor's documented MIDI implementation**, decision 004's spec tier: a note, a control change or an NRPN a control sends is in the vendor's guide, named with its page in [devices.md](../devices.md); a control whose number nobody documented is left out and listed (each driver's `leftOut`).
- **They change only what is playing, and we never save it.** The way back is the device's own saved patch or project, as the device keeps it: loading it again, or switching the device off and on, undoes any live change.
- **The line: no SysEx, no program change that saves or loads, nothing that stores.** A control whose message the device keeps of its own accord (the EP-133's FX knobs, kept in its project) is left out too. The app sends only notes and control changes to a device's output (`isLive`, `devices.play`), whatever a panel holds.
- **A driver's remote control is data in core** (`RemoteControl`, `src/core/devices/remote-control.ts`): the parts that listen on a MIDI channel of their own, each with the vendor's default and range, and the panel for the channels set, in webmidi's panel format; the app draws it with webmidi's `PanelView` under a "Remote" heading on the device's page while the device is online (`src/app/drivers/RemoteControl.svelte`), each part's channel a setting kept in the browser.
- **The word is "remote control"** in code and docs: "remote" alone is the sync's ([shape.md](../shape.md)).

## Why

- A vendor's MIDI implementation is what its own controllers and every DAW send; it is the least surprising thing to send, and it is written down.
- Nothing kept on the device changes, so no snapshot is needed before it and no recovery story gates it: the device's saved state is the snapshot.
- A panel as data keeps each message reviewable where it is defined, and testable to the byte without a device.

## Consequences

- Each message a remote control sends is tested in core against bytes written from the vendor's guide (`src/core/devices/remote-control.test.ts`).
- The Circuit Tracks' and the EP-133's remote controls are read from their guides and run against a fake output in Chromium, not yet on hardware.
- Saving a patch or a project from a remote control, or recalling one by program change, is a write or a load, and waits for decision 004's path.
