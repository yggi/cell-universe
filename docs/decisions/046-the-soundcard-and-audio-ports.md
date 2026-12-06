# 046 · The soundcard: one owner of playback, the output chosen by its label, audio ports on a device

**Date:** 2026-12-06 · **Status:** proposed; sections 1 and 2 built, section 3 for discussion (the owner, 2026-12-06, cell-universe#46: "the soundcard is a device with a driver, it owns record and playback"; "prepare a pr for 1 and 2. and 3 for discussion").

## Context

The app had three audio contexts, each sending to the system's default output: audition (`src/app/audio.ts`), the score player's browser voices (`src/app/player.ts`, a context per play, past the playback tap), and Record's capture and monitor (`src/web/recorder/capture.ts`).
A device has MIDI ports only: a driver's `ports` are MIDI name patterns (decision 013), a device page one `port`.
The owner sees the computer's audio input and output as a device of its own, and the EP-133 (by the owner's word, to check) and the LiveTrak L6 (#7) as audio interfaces too; a setup's audio cables (#6) need somewhere to start and end.
Decision 012 needs no new kind for this: recordings and scores are sources, instruments and processors transform, devices host engines (decision 007); what is missing is where sound leaves and enters the computer.

## Decision

### 1. One owner of playback

Everything the app plays goes out through one audio context and its output (`src/app/audio.ts`'s `output()`): audition, renditions, cells' renders, takes, and a score's browser voices, each play of a score a bus of its own on it.
Record's capture keeps its own context, since it opens at the rate the person chooses, and its monitor is sent where playback goes.

### 2. The output chosen in this browser, by its label

- The person chooses an output in the context of the Devices and Record views (`src/app/AudioOutput.svelte`); every attached context is sent there by `AudioContext.setSinkId` (`src/app/output.svelte.ts`).
- The choice is kept in this browser's storage by the output's **label**, never in the library: an output's id is per site and per machine and changes when the site's data is cleared, while its label is what the system calls it, as a MIDI port's name is (decision 013); a library synced to another computer carries no choice that means nothing there.
- With no choice, or the chosen output not connected, the system's default plays, and the person is told; the choice is kept and applies again when the output returns.
- A browser without `setSinkId` plays to the default and says so; the browser names its outputs only once an input has been allowed (Chrome), and the section says that too.

### 3. Audio ports on a device (for discussion; nothing built)

- **"Audio interface" is a capability**, not a device of its own: a driver that is one declares its audio ports' name patterns beside its MIDI ones, so the EP-133 stays one page with both, and the L6 too.
- **`soundcard` is a generic driver** that claims any audio interface no other driver claims: the built-in card, an unknown USB box; found by `enumerateDevices()`'s labels as MIDI devices are by their ports' names.
- **No page is needed to hear anything**: a soundcard page names an interface and places it in a setup; without one, sections 1 and 2 hold.
- **A device page keeps its audio ports by label** (an `audio` key beside `port`): a change to the format, so the owner's to approve, and the format's next version if a reader of this one would misread it.
- **The setup's cables (#6) join audio ports**, and the soundcard's are the computer's end of each; a score played on a device and its sound taken back by an input is then a setup's route, recorded as a take whose `source` is the device.
- **The words** _soundcard_ and _audio interface_ go into the hub's glossary before a file of the format carries them (the charter's rule 11).

To check before section 3 is built, each with its source: the EP-133 as a USB audio interface (TE's documentation, the OS it came in, its channels); the Circuit Tracks as USB MIDI only (Novation's User Guide v3); `setSinkId` on Chrome for Android (decision 002); a USB interface's channels in and out, per platform.

## Why

- **One owner** is the smallest step that makes the output a choice at all: a context made per play, wired to the destination, can be sent nowhere else.
- **A label, not an id**: the library is synced and shared (decisions 005, 015); an id is neither stable nor portable, a label is both, as decision 013 found for MIDI ports.
- **A capability, not a second page**: the EP-133 is one instrument whatever wire it is reached by; a second page would split what it holds from where its sound goes.

## Consequences

- A new place that plays sound calls `output()` and connects to its node; a new context that sounds is attached to `output`.
- Section 3 waits for the owner's word on the format and the facts above; #6 and #7 build on it.
