# 030 · Peaks are kept beside the library: a cache by the file's hash, so a page draws before its file is read

**Date:** 2026-12-06 · **Status:** proposed (cell-universe#15: "Waveform peaks stored beside the sample (#1's open item): choose the resolution and name it"; the bound: "a page opens with its waveform in under 100 ms for a 300 s take").

## Context

A 300 s take, 32-bit float at 48 kHz, is 57.6 MB.
Opened, its page took 173–206 ms to draw its waveform in headless Chromium: 14 ms to start reading, 83 ms reading it from OPFS, 38 ms decoding it (once 100 ms, before float and 16-bit were read as typed arrays), and the rest the peaks and the first frame.
The read alone is most of 100 ms, so only a waveform drawn before the file is read can meet the bound.

## Decision

- **A recording's peaks are kept in the library's hidden `.peaks/`, by its file's hash** (`src/core/audio/peaks.ts`, `src/web/peaks.ts`): a cache, never a page, as `.renditions/` is (decision 010); deletable at any time, never mirrored (decision 015), made again when missing or of another `PEAKS_VERSION`.
- **The resolution: a min and a max of each 256 frames of the mono mix, as 32-bit floats**: 450 KB for a 300 s take at 48 kHz, so a waveform as wide as a screen draws its envelope exactly, and one zoomed past a block waits for the file; the file is `CUPK`, a 24-byte header (version, block, rate, frames), then the pairs.
- **They are kept when a file comes in** (an import, a take saved, a bounce) and when a page is first opened without them, a second after its file is decoded.
- **A page draws from them first**: cell-ui's `Waveform` given the mins and maxes in turn as a take at 2/256 of the rate, the same duration; the editor comes once the file is read and decoded.
- **The decoded take carries them too** (cell-ui's `Take.peaks`, from v0.4.1): the editor's waveform reads them as its blocks rather than make its own in one pass over the take, 59 ms of a 300 s take's arrival (#27).

## Why not the others

- **Peaks as an attachment beside the sample, a file of the library's own**: a change to the library's format (decision 005) for what is derived from a file and can be made again; a cache is what the format already allows (docs/format.md: what starts with a dot is not the library's).
- **Only the mins and maxes as a take, with no change to cell-ui**: enough before the file is read, but the decoded take's waveform then made its own pyramid on the page in one task of 59 ms (#27); the take's optional `peaks` is an addition to its tagged API that no other consumer notices.
- **Finer blocks** (64 frames): four times the file for a zoom the file is read for anyway; coarser (1024): a 1440-pixel waveform of a short take would show its blocks.

## Consequences

- A 300 s take's page draws its waveform 14–41 ms after its route changes, three opens in each of two runs (`tools/page/e2e.mjs`, headless Chromium, 2026-12-06); its spectrogram (about 1.8 s) and its scalogram (about 1.8–2.3 s) compute in cell-ui's worker with no long task on the page.
- When the file arrives, it is decoded at once (a mono float file's channel is a view of its bytes) and the editor mounts with no long task over 50 ms on the page, where it was one task of 134–148 ms (#27; against cell-ui v0.4.1, 2026-12-06).
- A SilverBullet space opened on the library may need `.peaks/` in its ignore list, as `.renditions/`.
