# 029 · A bounce chooses its rate and its depth: resampling is an edit, 32-bit float the default

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-05: "a take is 32-bit float by default (24-bit optional), other rates by a resampling edit", on yggi/cell-ui#15; cell-universe#15: "Resample in the editor: a bounce to another rate through the pure resampler").

## Context

A bounce (decision 019) wrote the edit at the file's own rate, mono 16-bit, the rendition's format.
A take is kept raw at 32-bit float (decision 024), so a bounce of one lost its depth, and nothing changed a recording's rate but a rendition for a device, which is a cache, never a page (decision 010).

## Decision

- **A bounce is written at a rate and a depth of its own** (`bounced` in `src/core/audio/render.ts`): the rendition's steps to the rate (mono, the recipe, the renditions' resampler, normalise, gain), then 32-bit float, 24-bit or 16-bit PCM.
- **32-bit float is the default**, as a take's: a gain past full scale is kept, nothing clipped; 24-bit and 16-bit are chosen beside the bounce, and hold and count what is past full scale.
- **Resampling is a bounce to another rate**, chosen in the editor's _Resample to_ (its own; 48 kHz, the Circuit Tracks'; 46.875 kHz, the EP-133's; 44.1, 32 and 22.05 kHz): a new page beside the original with its own file, its rate and bits as written, its body saying it was resampled; the draft is heard at that rate before it is written.
- **A rendition is unchanged**: `render` is the same steps written at 16 bits, the same bytes (`fixtures/vectors/rendition.json`), `RENDITION` still 1.

## Why not the others

- **Resampling as a recipe step** (a `rate:` the rendition applies): a recording's rate would be what its page says rather than what its file is, and every rendition and vector would change (decision 010).
- **16-bit by default**: what a device takes, made again by its rendition when it needs it; a bounce kept in the library keeps what it was given.
- **Keeping the channels**: a bounce is the rendition's mono mix, as decision 019 made it; a stereo resample would be a second path through the resampler, left until a stereo device asks for it.

## Consequences

- A bounce is 32-bit float unless 24-bit or 16-bit is chosen; one made before this was 16-bit, and stays so.
- `node tools/record/e2e.mjs` resamples a take to 46,875 Hz: its page reads 46875 Hz, mono, 32-bit, the trimmed take's length.
