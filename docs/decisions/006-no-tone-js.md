# 006 · No Tone.js

**Date:** 2026-12-05 · **Status:** accepted (the owner, in the planning conversation of 2026-12-05): "drop it if cells already does all we need".

## Context

At yggi/cells 0db98db, cells renders synthesis itself: `createRenderer` and `pieceAudio`, pure typed arrays that run in a worklet, `writeWav` (decision 062), superdough's meaning for its parameters.
It does not play sample files; a sample library needs audition, scrubbing and editing of recorded audio, which Web Audio does directly.

## Decision

- **Synthesis** (a cells item heard, rendered into a sample) is cells' renderer.
- **Samples** are played and edited with Web Audio directly (`AudioBuffer`, source nodes, a worklet where needed).
- **Renditions** are made by a pure resampler, not `OfflineAudioContext`, so they are the same on every machine and can be held to vectors.
- **No Tone.js.**

## Consequences

- One synthesis engine across Cell studio's examples, Jambot's sessions and this library.
- A resampler is written or lifted, and tested; its vectors can become a hub contract.
