# 180 · Audio played live through a processor of cells

**Date:** 2026-12-18 · **Status:** accepted, built (the owner, 2026-12-18: "planying audio through cells live, with a tape-echo audio processor fragment intended for cell-universe") · Builds on [059](059-event-processors-written-in-cells.md), [162](162-engines-bring-pages-and-the-seed-is-a-default-set.md) and [166](166-a-part-goes-through-a-processor-and-every-processor-plays-over-held.md); cells' decisions 117 (tapes), 118 (`s=input`), 122 (a set, no compile) and 133 (taps)

## Context

Processors of cells played over notes alone: a score's `&in` or the keys held.
cells v0.37.1 plays a live audio input in its shell (`s=input(name)`, `createLivePlayer({ inputs })`, `LivePlayer.connect`) and records sound onto tapes (`write=`, `read=`, `at=`, `length=`, `erase=`).
So a piece of cells can process audio as it comes in, and this computer has inputs (decision 078) to play into it.

## Decision

1. **A processor of audio written in cells** is a processor page with `stream: audio` and `engine: cells` whose piece plays over `&in s=input(in)` (`takesInput`, `src/core/cells/audio.ts`): the input is always named `in`.
2. **Its page plays it live through an input** (first `src/app/AudioThrough.svelte` and `through.svelte.ts`; since decision 185's step 7 the stage, `src/app/AudioProcessorStage.svelte`, one audio lane through it): an input of this computer's chosen (the system's default where none is), opened as for recording, played into the piece on cells' shell with the hands' ring (1536 frames), on the app's output; one at a time.
3. **What it says as it plays**: the input's level and what it plays, read back by cells' taps (`voice:in` and `mix`) as two meters; how long after it comes in it is heard (the shell's ring, the devices' own latencies on top), and frames that came too late.
4. **Its controls are the piece's live `free()`s** (`controlsOf`, `played`), a slider each, named by their cell and what they set, moved as it plays with no compile.
5. **The seed brings a tape echo** (`processors/seed/tape-echo`, `SEED_VERSION` 12): a loop of tape a beat long, its head a lap behind the write head, each lap wiped by `erase`, darkened and saturated as tape is, the echo mixed under the input. Its three controls (the beat's tempo, `erase`, the echo's level) move as it plays.
   Beside it since `SEED_VERSION` 16 (the owner, 2026-12-20, on the audio processors' concept: a few general processors, the equalizer once cells has shelving and peaking bands): a **Filter** (`processors/seed/filter`: a low cut and a high cut in series, 24 dB an octave, each with its resonance, a drive, the output level; its cutoffs turned as frequencies, cells' `scale: 'log'`) and a **Compressor** (`processors/seed/compressor`: cells' voice compressor's threshold, ratio, knee, attack and release, and the output level), each control moved as it plays.

## Why

- **The tape's own loop is the echo's feedback**: at v0.37.1 a tape can't record its own head, so the repeats come from a tape as long as the delay, recorded over less than wholly each lap (`erase`); a click is heard again a lap later, quieter each time (`audio.test.ts`).
- **The input is named once**, so a page needs no setting to say which voice listens.

## Consequences

- A processor of audio isn't yet a link in a setup's chain (decision 133) or put on a device's audio; only its page plays it.
- `tools/through/e2e.mjs` plays the tape echo through Chromium's fake microphone: both meters move, it is heard within 50 ms, its time moved as it plays with no new start, Stop lets the input go.
