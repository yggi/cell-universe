# 213 · A device added by hand, and reached through a cable

**Date:** 2026-12-31 · **Status:** proposed · Builds on [212](212-a-device-page-is-a-layer-over-its-driver.md), [064](064-an-agent-works-any-device-and-diagnoses-a-setup.md) and [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md)

## Context

A device was added only as it was found on a port, and what its page says of it (decision 212) was written as text.
A synth on a DIN cable has no port on this computer: MIDI reaches it through an interface, or through a device that passes MIDI on, which a setup's cables already say.
Nothing was played there, since every message went out by a port of the device's own.

## Decision

1. **A device is added by hand** (Devices › Add a device…): its name, what reaches it, its jacks and its channels, or another described device's page to start from.
   What reaches it is a MIDI port here that no device speaks by, a jack of the loaded setup's devices, or nothing yet; a cable is written to the setup in the same change, with one Undo.
   Its page is a `midi-device`'s like any other, with no `port` where none was chosen (`src/core/devices/describe.ts`).
2. **What a page says is edited in the app** (Edit › Names, on every device but this computer): a table for its jacks, its channels, its programs and its controls, each row opened in a dialog.
   An entry is changed where it stands, and every other stays as it was written, one that can't be read among them, shown as such.
   A jack or a channel renamed keeps the `id` it went by, so its cables, its programs and its controls stay its; a channel taken out takes what is named on it, asked first.
   It is written at once, with an Undo: a name is a fact about the device, not a value tried out, so it has no draft.
3. **A control named by hand says what it does**: "sets a value" unless the person says more, written as its `impact`; one learned in the log and left open is still experimental, and asked for.
4. **A device with no port of its own is reached over the loaded setup's cables** (`reachOf`, `src/core/setups/reach.ts`): from this computer over the port of a device that is plugged in, through each device on the way that is known to pass MIDI from the one jack to the other.
   Known means its driver says so, or its page does (`thru`, a jack that passes on another's, its USB among them).
   A device that says nothing passes nothing here, though the paths an agent asks for (decision 064) still take it to; nor does a cable whose jack its route leaves open where several would do, or one that a check found dead.
5. **A device that passes the notes of some channels alone lets those through and nothing else**: a Circuit Tracks sends its MIDI 1 and 2 tracks' notes on by its MIDI Out (its guide, p. 103), so a synth there is played on those two channels, and gets no control and no program change, since the guide says nothing of them.
6. **What goes through a device is judged by it too**: a message's impact (decision 073) is the greatest on any device it passes and on the one it is for.
7. **A device reached so is here**: its voices are targets, its Remote, its programs and its knobs play, a patch passes to it, and its page and its keys say what it is reached through; back from it the same way, where the devices on the way pass its jack on to their USB.
   What reads or writes a device (SysEx, a snapshot, an editor) still needs a port of its own.
8. **A stranger plugged in is never taken for a device described by hand**: the generic driver's page is known by its port alone.

## Consequences

- An interface with no driver is described once: its page given a jack that passes its USB on.
- A device's port here can be said later on its Names page, as it is plugged in.
- A person playing through a cable needs the setup loaded; without one, the page says what is missing.
- Several devices on one interface hear each other's channels, as they do on the cable.
- What arrives from an interface is heard as from each device cabled to it, since MIDI doesn't say which sent it.
- Nothing here was run on hardware.

![A device added by hand](213/add.png)

![Its names](213/names.png)
