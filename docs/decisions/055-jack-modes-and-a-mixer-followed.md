# 055 · A jack's mode chosen in a setup, and the L6max's mixer followed as it moves, nothing asked of it

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "modes key yes, I have the L6max. go ahead. more info on the midi implementation: https://midi.guide/d/zoom/livetrak-l6max/. we have to check if we can read the state somehow.").

## Context

Decision 054 left a setup's `modes` for the owner, who said yes, and named the L6max as theirs.
The L6max's state can't be read: its manual's MIDI chart has no SysEx and no request, Zoom's "MIDI capabilities of the LiveTrak L6" lists "Control change output when operating the mixer" and "Program change output when switching scenes", and nothing that answers [read: zoomcorp.com, 2026-12-06]; Zoom's three supplementary manuals change nothing of its MIDI [read].
The one dump known is L6 Editor's on the port Zoom says not to use, reconstructed by a third party from captures: it holds the editor's settings (the CC map, the MIDI channel, the pads, the effects' parameters), not a fader, a mute, an EQ or a pan [read: philmillman/zoom-l6-companion `docs/PROTOCOL.md` @ d97fb14].
midi.guide gives the L6max's CC numbers, one per control, 94 in all, with no source named [read: pencilresearch/midi `Zoom/LiveTrak L6max.csv`, contributed by benjaminfox, CC BY-SA 4.0]; they are the CC map in the dump L6 Editor was recorded reading from an L6max (`editor-captures.json`, `maxA-connect`, same commit), so the factory's most likely, though that L6max is not shown to have been at its defaults.

## Decision

### 1. A setup names the mode each jack is used in

- `modes` on a setup's page, a list of `device`, `jack` and `mode` by the driver's ids, only where a jack isn't in its first mode; a reader that doesn't know the key, an entry it can't read, or a mode the jack doesn't have, passes it by, so the format stays version 4 ([format.md](../format.md)).
- A node's anchors, its USB wires and what passes it follow its jacks' modes: the L6max's USB in stereo mix carries 2 channels to the computer, in file transfer none, its MIDI OUT in Thru passes its MIDI IN.
- Chosen in the setup's Modes list, a jack with more than one mode, with an Undo; its first mode written as no entry.

### 2. The L6max's mixer is followed, not read

- What its control port sends, on the channel set in L6 Editor (1 until said otherwise, this browser's), is folded into what is known of it (`followMixer`, `src/core/devices/livetrak/mixer.ts`): a control is known from when it is first heard, a scene switched forgets them all, since a scene sets every one.
- Its device page shows its eight channel strips as heard, each control unknown until moved, the scene last switched to, its effect and compressor; nothing is sent, and the page says the mixer can't be asked.
- Its 94 controls are named by the default map, a driver's `controls` (decision 027), so the MIDI log names what it hears; a map the person changed in L6 Editor is learned there over the driver's.
- The L6's map (midi.guide's differs) waits for a trace that agrees with it.

### 3. Still nothing is sent

- A control set from here is documented (Control Change) but overwrites what nothing could read first, so it has no way back (decision 004); one heard since the page opened could be set back, which is the owner's to allow.
- L6 Editor's port is not used: Zoom says not to, its session is held by a heartbeat, and its dump holds no mixer state. (Since decision [227](227-a-livetrak-read-over-its-editors-port.md) its settings are read there, nothing written.)

### 4. A page named for its device

- A driver may give the title a device's page is given when found (`title`), where its port's name is no name for it: the L6max's page is `LiveTrak L6max`, its `port` still the Mixer Control Port.

## Why

- **Followed, not guessed**: the mixer says what moves, so what is shown is what it said; what it hasn't said is shown as unknown, never as a default.
- **A scene forgets**: a scene sets every control to what it kept, which nothing here knows.
- **The map a third party's, named as one**: midi.guide names no source, but the editor's own dump agrees with it, and the person can change both.
- **Modes only where not the first**: a page written by hand stays short, and a driver's default is the device's own.
