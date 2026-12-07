# 086 · Stereo kept, folded or split, and the recorder's rolling buffer

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "editing stereo mixes should keep them stereo, with optional down-mixing to mono with pan, or splitting L/R into two mono samples (with auto-suggest when it appears like two separate voices, not a stereo signal). also attach cells and investigate what is needed for stereo/multichannel support through the pipeline … record split into two; sample recording … and background recording … investigate, do what you can in one round and file the rest") · Amends [029](029-a-bounce-chooses-its-rate-and-depth.md)'s bounce, [075](075-an-effect-in-a-recipe-and-a-file-overwritten.md)'s effect and [084](084-a-hull-a-mix-and-names-suggested.md)'s note that every bounce is mono

## Context

Every bounce was mono: `rendered` summed a recording's channels, so a stereo take's edit, its effect, its slices and an overwritten file all came out in one channel.
Cells renders in stereo throughout and keeps a stereo sound's two sides (read at `@yggi/cells` v0.35.1: `Rendered.mix` a pair, `src/engine/render.ts:52-55`; every effect cell-universe sends runs per side, `render.ts:343-484, 570-605`); the folding was ours (`effectTrimmed` summed what came back).
Two microphones or two instruments on the two sides of one file are not a stereo picture, and want to be two recordings.
Record was one view for short sampled takes; long, multitrack recording in the background had no place.

## Decision

1. **A bounce keeps its channels** (`bounced`, `src/core/audio/render.ts`): each channel through the recipe, resampled, normalised by one gain across all, written at its depth (`encodeWav16Channels` added for 16-bit). A device's rendition (`render()`) stays mono, and the vectors with it.
2. **The effect is heard and bounced in stereo**: the edit before it written with its channels, cells' pair kept for a stereo sound and folded back for a mono one, the tail cut where every side is silent (`effectTrimmed`, `src/core/cells/effect.ts`).
3. **A bounce says what it writes of the channels** (`ChannelsOut`, `src/core/audio/stereo.ts`): both, mono by a pan (−1 the left alone, 0 their mean, 1 the right alone), the left or the right alone. Not a recipe's key: a recipe still plays every channel (a format change, #117). Choosing anything but both turns the editor to Bounce.
4. **Split into left and right** (`splitSides`, `src/app/edits.svelte.ts`): the edit's two sides each bounced into a mono recording titled `… L` and `… R`, one change with one Undo.
5. **The two sides are read** (`readStereo`): the samples' correlation, the balance, and how the two sides' 20 ms levels move together, over the first minute; silent or the same sound in both (correlation ≥ 0.995, within 1 dB) is `mono`, one side 30 dB under the other `one-sided`, little shared (|correlation| < 0.3) at different times (levels' correlation < 0.5) `dual`, else `stereo`. The editor's Channels menu says why in words and suggests one action: split two voices, fold the same sound, take the side that sounds; its button carries a dot while it suggests one.
6. **Each side seen**: "Left and right" under the waveform draws the left above and the right below, both edited as the waveform is, the pitch's shade from the left.
7. **The recorder's rolling buffer** (`src/core/audio/rolling.ts`): the input's newest seconds in a ring (30 s by default, 5 to 300), each frame named by its place since the input opened, read while held, how long a frame has left and a warning in the ring's last quarter; an armed take's slices widened by a margin (250 ms by default, 0 to 2000) and joined where they meet; a direct take's triggers only cutting it. The core of the sample recorder (#115); the app does not use it yet.
8. **Recording in two**: the sample recorder, one sheet with the editor's (#115), and background recording, long and multitrack from the audio icon and tab (#116).

## Why

- **Keeping is the default**: an edit changes what the person asked, not the channels they recorded.
- **Folding and splitting are a bounce's** until a recipe has a word for them: no format change in this round (#117).
- **The reading suggests, the person chooses**: two voices that take turns and a wide stereo picture of one sound can share numbers; the words say which numbers led to the guess.
- **The ring in core** so its arithmetic (a slice's frames as the ring moves, a margin's joins) is tested without a microphone, as `TakeMachine` is.

## Left

#115 (the sample recorder's sheet), #116 (background recording), #117 (a recipe's channels, format 7), #118 (renditions per target, cells' stems, more than two channels).
