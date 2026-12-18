# 178 · Keys a cell-ui keyboard: what is shown kept apart from what sounds

**Date:** 2026-12-18 · **Status:** accepted, built (the owner, 2026-12-18: "piano with octave switcher, variable size, multitouch, showing and playing notes, in chromatic color, as a cells-ui ready core widget (note: we have to differentiate between an event/option for 'show this note' and 'play this note')"; step 1 of #339) · Builds on [016](016-the-tablets-layout.md), [061](061-a-ui-layer-staged-for-cell-ui.md), [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md) and [160](160-an-instrument-is-played-on-one-widget-its-audition-a-duet.md)

## Context

Every keyboard in the app was webmidi's `Keys`: one span, one lit set for both what a score plays and what a hand holds, its colours webmidi's palette, its size a CSS variable, and the octave buttons each caller's own (the audition had them, the performer and the MIDI tab had none).
The audition is to become one pipeline with perform (#339); its keys come first, as a widget that needs nothing of that pipeline.

## Decision

1. **`src/ui/Keyboard.svelte`, with its geometry pure in `src/ui/keyboard.ts`** (lifted from webmidi's `core/keyboard.ts` @ v0.18.0), staged for cell-ui: it imports nothing but itself and Svelte, and reads only its tokens.
2. **Its span shrinks before its keys do**: the span wanted is shown whole while each white key is at least 28 px wide (44 px on touch, decision 016), else as many whole octaves as fit (at least one) about its middle; its height is a prop.
3. **An octave switcher of its own** (`switcher`, `bind:shift`), within MIDI's 0 to 127, the shown span's Cs beside it; keys held are let go as the span moves.
4. **Multitouch as webmidi had it**: a pointer a finger, a finger sliding plays each key it crosses, two fingers on one key sound until the last lifts, lower on a key is louder (32 to 127).
5. **Shown and sounding kept apart**: `shown` notes are lit faintly, to be read; `sounding` notes (from elsewhere) and the keys held here are lit full. It says what is struck and let go (`onnote({ note, velocity, on })`) and plays nothing itself; without `onnote` it is only read.
6. **Each key in its pitch class's hue**, C red round to B, the chromatic hairline's twelve stops (`PITCH_HUES`, 089); the keys themselves ivory and ebony in either theme.
7. The audition's keys, the performer's and the MIDI tab's are this one; webmidi's `Keys` is no longer used here.

## Why

- **Show and play are two different things**: a score lit on the keys tells a player where to go; a note sounding tells what is heard. One set could not say both.
- **A widget first**: the pipeline of #339 (processors, seats, the setup's running play) can be built under keys that already hold.

## Consequences

- No caller passes `shown` yet; the audition will light a score's coming notes with it (#339 step 3).
- Pads move onto the same surface core next (#339 step 2).
- `tools/device-page/e2e.mjs` holds two fingers held at once, one sliding on, C's hue and an octave up; `keyboard.test.ts` the geometry.
