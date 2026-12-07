# 096 · A soundcheck plays a voice where a setup hears it

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "soundcheck - an advanced feature for setups … play notes on the tracks and listen on the L6max, checking first if we get any signal at all … check the volume, suggest gain-staging improvements … check tuning, loudness, clipping, noisefloor, ground loop noise … create an 'expected' fingerprint of the sound … a general feature, working for all playable devices"; then "separate page for fingerprints. targets sound ok, let's start with that and expose them in the settings … we might go for the simpler step goal 'take a sample from the instrument for all notes in a given range'") · Builds on [033](033-tags-suggested-from-features.md), [048](048-setups.md), [068](068-where-notes-are-heard-by-device.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md) and [088](088-a-recipes-channels-and-recording-in-the-background.md)

## Context

Decision 048 checks a wire by playing one documented note and listening for it where the route enters the computer.
It answers whether a signal gets through at all, from two peaks, and listens to an input's first two channels mixed.
A mixer such as the L6max sends each of its channels to the computer on a USB channel of its own (decision 088's tracks), so the computer can hear one device apart from the rest.
The app already plays any device's voices (decision 068), measures a sound's level, clipping and pitch (decision 033), and knows each device's parameters with where their values came from (decision 074).
Nothing put these together: playing a voice across its range where the setup hears it, and saying what is wrong with each note and what to do.

## Decision

1. **A soundcheck plays a voice note by note** (`src/app/soundcheck.svelte.ts`, the Soundcheck view, from a setup page's Soundcheck…).
   - The voice is any online device's that plays pitches or drums; a voice that only passes notes on is left out.
   - Pitched, a range from one note to another every so many semitones (C2 to C6 by semitone by default); drums, each of its pads.
   - Each note: 400 ms of silence listened to, then held (1000 ms by default) and let ring (500 ms), then 200 ms more for the input's latency (`LATENCY_MS`), so what arrives late counts as the note's.
   - At most 128 notes and 10 minutes a run; a note held 50 ms to 10 s, its ring up to 10 s (`NOTE_BOUNDS`).
   - Notes only, through the voice's guarded sender: nothing written to the device (decision 020), the impacts' allowance asked (decision 073).
2. **Heard where the setup says** (`soundcheck.hearing`).
   - The voice's device's audio is followed along the setup's routes to the computer by decision 048's `listenPath`, a cable first, else its own USB audio.
   - The jack the route enters the interface at names the track that carries it: a driver's track says its jack (`TrackSpec.jack`; the LiveTrak's `input-N`), so Circuit Tracks into INPUT 6 is heard on the L6max's Input 6 alone.
   - The person may choose another input, a track by name or the whole input.
   - The input is opened as Record opens one, only the wanted channels kept on the page in a rolling buffer, each note cut out by its frames (`src/web/recorder/listening.ts`).
3. **Each note measured** (`src/core/soundcheck/measure.ts`, pure).
   - The silence before it: its floor (dBFS RMS) and mains hum, 50 or 60 Hz and two harmonics against six quiet frequencies at least 10 Hz off them, by Goertzel's over a Hann window.
   - The silence is measured clear of its first and last 50 ms (`GUARD_MS`), where an input's jitter carries the last note's ring or this one's start.
   - The note: heard as decision 048 hears (12 dB over the silence and above −60 dBFS), its peak, loudness, clipping and envelope by decision 033's features, its DC offset.
   - Its pitch by McLeod's estimator within a fifth of the note played, the median of the clear windows within 20 dB of the loudest, so an octave isn't taken for it; its offset in cents at the tuner's A4. A drum's pitch is not looked for.
4. **Held to targets kept in Settings** (`src/core/soundcheck/targets.ts`, the Soundcheck group, with the library).
   - Peaks between −18 and −6 dBFS; in tune within 10 cents; silence at most −70 dBFS; hum at most 10 dB over the silence.
   - A note's findings each a line and a verdict (decision 089): nothing heard and clipping red; quiet, hot, out of tune, a noisy floor, hum and DC amber (`findingsOf`).
5. **The run said as a whole** (`summaryOf`).
   - How far to move the gain so the loudest note peaks in the middle of the window (−12 dBFS by default), the device's own level first, then the input's gain.
   - Tuning off on average (its master tune) told from a few notes off; the notes not heard named, first.
6. **The notes kept, if the person wants them**: each heard note a recording of the track's channels from note-on through its ring under `recordings/sampled/<title>/`, tagged `sampled` and its note, and a crate of them, as one change with an Undo. This is the simpler step: an instrument sampled across a range.
7. **Next, in order, each its own change** ([cell-universe#145](https://github.com/yggi/cell-universe/issues/145)):
   - the gain suggestion sent as a plan of a parameter a driver declares as a voice's output level (decision 074's diff, asked once, with its way back); a knob only the device's face reaches said in words;
   - a fingerprint, a page of its own (the owner's choice), beside the setup: each note's measures and a coarse spectrum, compared on later soundchecks within a spread learned from a few runs; its keys proposed to the owner before any is written, as a change to the library's format;
   - the agent's `soundcheck_run`, and finding where audio goes by playing and listening (cell-universe#121), which shares the capture.

## Why

- **A setup already knows where a sound should arrive**: following its routes to the track a mixer gives each channel hears one device apart from everything else plugged in, which is what a soundcheck at a desk does.
- **The silence before each note** is the only time the floor and hum can be measured without the note in them, and it is short enough to keep a run of 49 notes under two minutes.
- **A pitch looked for only near the note played** keeps a loud harmonic from reading as an octave off, which would tell the person their synth is broken when it is not.
- **Targets in Settings**: a podcast and a techno set want different windows; the defaults are a common gain-staging window and a tolerance a listener rarely hears.
- **The gain to the window's middle** leaves room both ways for the next note, which is louder or softer than any measured.
- **Keeping the notes** turns the check into a sampling pass, the first use worth having before fingerprints exist, and its recordings are what a fingerprint is later built from.

## Consequences

- `TrackSpec` gains an optional `jack`; the LiveTrak's tracks carry theirs.
- A route whose interface's driver names no tracks by jack is heard on the whole input.
- Whether the L6max sends its channels to USB before or after its faders is not yet known (its manual doesn't say); it decides whether "quiet" means the fader or the gain knob, and is checked on hardware in cell-universe#60.
- `node tools/soundcheck/e2e.mjs` runs a fake Circuit Tracks into a fake interface through a soundcheck and keeps its notes.
