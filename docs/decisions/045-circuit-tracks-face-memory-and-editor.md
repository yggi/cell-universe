# 045 · The Circuit Tracks: a face as it stands, its synths' working memory, and a patch editor apart

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "improve and disentangle the circuit tracks device. separate patch editor and frontend/remote control. improve the frontend, buttons at the correction position for synth1,2 instead of tabs, add midi 1,2 etc. align it with the new architecture. bring forward loading a circuit tracks instrument to working memory").

Amended by [067](067-every-action-has-an-impact-and-each-actor-an-allowance.md) (2026-12-07): a patch loaded into working memory is a parameter, done at once by default; asked only where the person's allowance says.

## Context

The Circuit Tracks' code was five files side by side in `src/core/devices/` and two in `src/app/drivers/`, and its remote control did three jobs at once: the face, a block per synth with every patch parameter, and reading both synths back.
Its face chose a track by tabs above it, where the device chooses by eight buttons below its knobs, and it had no MIDI tracks and one tab for all four drums.
A patch from the library could be read but not played: loading one into a synth's working memory was listed as to do, though decision 009 already allows it (Replace Current Patch writes RAM only, documented on p. 13 of the Programmer's Reference Guide).
The owner gave two TouchOSC layouts by Circuit Hacks, NC Editor (`NC Editor.tosc`, dated 2025-12-15, sha256 `f99a464d…`) and NC Companion (`NC Companion.tosc`, 2025-08-01, sha256 `5744b148…`), whose Lua scripts speak to the device.

## Decision

**The driver is a folder** (`src/core/devices/circuit-tracks/`): `driver.ts` reads, `sysex.ts` speaks patches (documented messages apart from what is only heard), `face.ts` lays out the face, `remote.ts` is the remote control, `parameters.ts` and `programs.ts` its tables, `editor.ts` the patch editor's fields; its app side is `src/app/drivers/circuit-tracks/`.

**The face stands as the device does** (User Guide v3, p. 15): knobs across the top, the row of buttons, Preset, the eight track buttons (Synth 1, Synth 2, MIDI 1, MIDI 2, Drum 1–4, each in its colour) and Patterns, then the pads between their side columns.
A track button chooses what the knobs and pads play: a synth's macros (CC 80–87) and two octaves of notes, a MIDI track's notes on its channel, a drum's parameters and the four drums' notes.
A remote control may declare `faces` (`RemoteControl.faces` in `src/core/devices/remote-control.ts`), a panel per part, which a driver's own `Face` component places; webmidi's panels still draw and play every knob and pad, every part's runtime kept so what the device sends moves the right one.

**The device's choice is followed**: when it says a track was chosen on it (`F0 00 20 29 01 64 04 03 <track> F7`, read in NC Editor's script), the face chooses that track too; this is only listened for, never sent.

**The synths' working memory is one store** (`memory.svelte.ts`): what each synth plays, where it came from (read, loaded from a page, a new patch), and whether it was edited since; the face, the synth cards and the editor all read it.
Both synths are read once when the device is first seen, and again after a program change is heard.

**A patch is loaded into a synth** by Replace Current Patch (p. 13), from a patch page's actions or a synth card's Load…: asked first once a visit (decision 022), what the synth played read and kept as a snapshot first (decision 004), the synth read back after 20 ms and compared byte for byte, and Revert sends the one before.

**The patch editor is apart from the remote control** (`editor.ts`, `PatchEditor.svelte`): six pages (oscillators, mixer, filter and amp; envelopes and LFOs; the mod matrix's twenty slots; the macros; effects; voice), each field a byte of the patch with its range and its values' names, changed fields marked against the patch as it was read or loaded.
On a device page it edits the chosen synth's working memory, each change sent by its CC or NRPN as the Programmer's Reference documents it (slots 13–20 of the mod matrix, which have no NRPN, by the whole patch to RAM a fifth of a second after the last change); a knob turned on the device moves its field.
On a patch page it edits a draft, saved as a new page beside it (decision 019), and sent live while a synth plays that page.
A synth's patch is kept as a page with Keep; a new patch starts from the guide's defaults.

**Facts read in the TouchOSC scripts are written down, not sent**: a ping and its model byte, a request for the tracks' channels and the current pack, the pack list over the file protocol, Replace Patch to flash by pack and slot (docs/devices.md); none is run on hardware, and none is sent here until it is, by decision 004.

## Why not the others

- **Tabs kept, styled as buttons**: webmidi's tabs sit above their group; the device's buttons sit between the knobs and the pads, so the face is placed by the driver and the panels only fill it.
- **The patch editor as more of the remote control's blocks**: a patch is bytes before it is messages, edited on a page with no device at all; the remote control keeps what is live and nothing more.
- **Every edit sent as the whole patch**: 350 bytes a move is far more than a CC, and the guide documents a CC or NRPN for all but eight mod slots.
- **Reading the channels from the device** (`… 64 49 F7`, read in NC Editor): the guide doesn't document it, so the channels stay the person's to set.

## Consequences

- Decision 047 made the face data drawn by one view: `RemoteControl.faces` and `Face.svelte` became `RemoteControl.face` (`circuitFace`) and `Screen.svelte`.

- The remote control no longer reads the synths itself (`recall` gone); the memory store does, once.
- The channels' picker has MIDI 1 and MIDI 2; the MIDI tracks' macros stay out, as their template sets them.
- `tools/circuit-tracks/e2e.mjs` runs the face, the device's track notice, an edit sent live and a load with its question against a fake device in Chromium (by hand, not in verify).
- Not yet: any of it on hardware; a patch written to flash (decision 004's, and the address read in NC Editor waits for a trace of Components).
