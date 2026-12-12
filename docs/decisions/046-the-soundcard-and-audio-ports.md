# 046 · The soundcard: one owner of playback, the output chosen by its label, audio ports on a device

**Date:** 2026-12-06 · **Status:** accepted; sections 1 and 2 built first (cell-universe#47), section 3 after (the owner, 2026-12-06, cell-universe#46: "the soundcard is a device with a driver, it owns record and playback"; "prepare a pr for 1 and 2. and 3 for discussion"; then "merged, 3 as suggested. go ahead").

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
- **Who chooses is this computer's driver's to say** (`outputRouting`, `src/core/devices/local/driver.ts`): the app where the browser lists outputs by name, the system where it can't send elsewhere or lists none of its own, unknown while names are held back; where the system chooses, no list is offered and the devices online that play from USB (by their drivers' USB jacks) are named as where the sound may be going (`src/app/OutputRouting.svelte`).
- **Chrome for Android lists only its `default` output**, so Android chooses, and plays through one USB interface at a time: with the EP-133 and the L6max both plugged in, the EP-133 had it, and with the EP-133 off, the L6max did (the owner's tablet, 2026-12-07). Which one Android picks is its audio policy's (AOSP's "Combined audio device routing"), not seen; finding it by a note played and listened for is cell-universe#121.

### 3. Audio ports on a device

- **"Audio interface" is a capability**, not a device of its own: a driver that is one declares its audio labels' patterns (`Driver.audio`) beside its MIDI ports' (`src/core/devices/audio.ts`), so the EP-133 stays one page with both, and the L6 (#7) will too.
- **`soundcard` is a generic driver** that claims any audio interface no other driver claims: the built-in card, an unknown USB box. Nothing is stored on it, so it has nothing to read or write, and no MIDI: its page shows no MIDI log and no named controls.
- **Found by the browser's labels** (`discoverAudio`), as MIDI devices are by their ports' names: an input and an output of one name paired, once what systems add is taken off (`audioName`: Chrome's `Default - ` and USB ids, Windows' `Speakers (…)` and `Microphone (…)`, PulseAudio's ` Analog Stereo`, inferred from those systems' habits); the browser's own `default` and `communications` entries and PulseAudio's monitors left out. The browser names them only once an input is allowed, as it does the outputs.
- **A device page keeps the name its audio ports share** (`audio`, beside `port`), written when it is added, from MIDI, audio or both; never the browser's id. A reader of version 3 keeps a key it doesn't read, so this is no new version (format.md's rule). A page with no `audio` is matched to an interface of its driver when it is that driver's only one, as with `port`.
- **Online by either**: a device is online while its MIDI ports or its audio ports are there; what a driver does over MIDI (a read, a remote control) still asks for its MIDI ports.
- **A device page that is an audio interface offers Play through it** (everything the app plays sent to its output, section 2's choice) **and Record from it** (Record opened on its input); **a take from a device's input names the device as its `source`**, a link to its page.
- **No page is needed to hear anything**: a soundcard page names an interface and places it in a setup; without one, sections 1 and 2 hold.
- **The setup's cables (#6) join audio ports**, and the soundcard's are the computer's end of each; a score played on a device and its sound taken back by an input is then a setup's route, recorded as a take whose `source` is the device.
- **The words** _soundcard_ and _audio interface_ are for the hub's glossary (the charter's rule 11); proposed there by the owner, since this session reaches cell-universe alone.

Checked (`docs/devices.md`): the EP-133 is a class-compliant USB audio interface from OS 2.5, stereo in and audio out (TE's guide, read); the Circuit Tracks' USB carries MIDI only (a dealer's guide, searched). Open: the names a host gives the EP-133's audio ports, its USB rate and channels, and how many channels an interface gets in and out per platform.

## Why

- **One owner** is the smallest step that makes the output a choice at all: a context made per play, wired to the destination, can be sent nowhere else.
- **A label, not an id**: the library is synced and shared (decisions 005, 015); an id is neither stable nor portable, a label is both, as decision 013 found for MIDI ports.
- **A capability, not a second page**: the EP-133 is one instrument whatever wire it is reached by; a second page would split what it holds from where its sound goes.

## Consequences

- A new place that plays sound calls `output()` and connects to its node; a new context that sounds is attached to `output`.
- A driver that is an audio interface adds its labels' patterns to `audio`, each with where it was seen; #6 and #7 build on it.
