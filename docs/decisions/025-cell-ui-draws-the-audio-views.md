# 025 · cell-ui draws the audio views

**Date:** 2026-12-05 · **Status:** proposed (the owner, 2026-12-05: "advanced ui Widgets for audio visualization as a seed for the new yggi/cell-ui repo and cell-universe as the first consumer"; cell-ui holds all shared views).

## Context

Decision 014 lets in the family's components first.
Record needs a level meter with the trigger on it, a scope and a take's waveform; the family's other projects need the same, and [yggi/cell-ui](https://github.com/yggi/cell-ui) holds them.

## Decision

**`@yggi/cell-ui` at a tag** (`github:yggi/cell-ui#v0.6.0`), as `@yggi/ep133-sysex` is: `LevelMeter`, `Scope` and `Waveform` from `widgets`, `analyserTap` and `inputDevices` from `web`.
The app maps cell-ui's `--cell-ui-*` tokens to its own theme where it draws them (`--cell-ui-beam: var(--accent)`); a view of cell-ui's never reads the app's state.
A view this app needs and cell-ui lacks is asked for there, not drawn here.

## Why not the others

- **Drawing them here**: a meter with a trigger and a scope with afterglow would be drawn again by Jambot and Cell studio.
- **A branch, not a tag**: a change in cell-ui would reach this app unasked.

## Consequences

- Moving the pin is a pull request here that reads cell-ui's changes first.
- The sample editor's own waveform moved to cell-ui's `Waveform` at v0.2.0 (decision 028).
- At v0.6.0, a score's notes are cell-ui's `Roll`: in seconds as they play, swung and at the tempo chosen, with a playhead, zoomed and panned. Its keys and a tapped note are heard through the browser or the output the score plays through, as a note on and off on channel 1, the same messages the score sends there (`hold` in `src/app/player.ts`).
- Past v0.6.0, at yggi/cell-ui#39's commit until its next tag, a score of several parts has its notes coloured by part (cell-ui's decision 008, `colour: 'group'`), each part's group its place among the score's parts, as the performer lists them beside their swatches (`groupHex`).
- At v0.6.0, Record shows the input's tuning with cell-ui's `Tuner`, its pitch read in cell-ui's analysis worker every 50 ms.
