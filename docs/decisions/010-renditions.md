# 010 · Renditions: one pure path from a sample to a device's format, cached, with vectors

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05, asked for the resampler and the pack composer, cell-universe#4)

## Context

A sample is kept as its file and its recipe (decision 005, [../format.md](../format.md)); a device takes its own format: 48 kHz mono 16-bit for the Circuit Tracks, 46,875 Hz mono 16-bit for the EP-133 ([../devices.md](../devices.md)).
Decision 006 gave the conversion to a pure resampler, so that a hub contract can hold vectors for it and any implementation can be checked against them.
Web Audio's own resampling (an `OfflineAudioContext` at the target rate) differs between browsers and versions and cannot be held to a vector.

## Decision

- **One path, in `src/core/audio/render.ts`**: decoded (PCM 8, 16, 24, 32 bits; float 32, 64); mixed to mono by the mean of the channels; trimmed, reversed and faded in the source's frames; resampled; normalised (the peak to 32,767 / 32,768) and then the recipe's gain applied; rounded to 16 bits with no dither, a sample past the range held and counted.
- **The resampler** (`src/core/audio/resample.ts`) is a windowed sinc, polyphase over the rates' reduced ratio: 32 zero crossings a side, its cutoff 0.95 of the lower rate's Nyquist frequency, a Kaiser window of β 9, each phase's taps scaled to sum to 1. Measured in its tests: 18 kHz kept within 0.1 dB and 20 kHz within 1 dB from 44.1 to 48 kHz; 20 kHz under 80 dB when halving 48 kHz.
- **No dither**, so the same file, recipe and target always make the same bytes; dither can come later as a recipe key.
- **Vectors** (`fixtures/vectors/rendition.json`, written by `npm run vectors` and checked by a test): an input named as a signal, a recipe, a target, and the output's frames, clipped count and SHA-256. They are proposed to the hub as the `rendition` contract when a second implementation needs them.
- **A rendition is a cache, never a page**: kept in the library's hidden `.renditions/`, named by the hash of its key (the source's hash, the recipe, the target, the steps' version `RENDITION`), deletable at any time. A file that already fits its target with no recipe is used as it is.

## Consequences

- A vector's hash depends on `Math.sin` and `Math.exp`, which ECMAScript leaves to the engine; V8 is what the family runs. A vector that fails elsewhere by one step of 16 bits says so, and the contract will then compare samples within one step instead of hashes.
- A change to any step, the filter included, changes the vectors and bumps `RENDITION`, so cached renditions are made again.
- Rendering runs on the page's thread; a long sample may hold the page for a moment, and a worker comes when that is felt.
