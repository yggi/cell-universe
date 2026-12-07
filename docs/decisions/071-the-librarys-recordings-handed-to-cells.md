# 071 · The library's recordings handed to cells

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "merged, go ahead with the follow-ups"; the follow-up, from decision 052 and [cells-processors.md](../cells-processors.md)'s second gap: the worker handed cells no recording).

## Context

Since v0.35.1 a cells voice plays a recording the host hands in, `s=sound(…)`, named by its bytes' hash, `sound(sha256:…)`, or by a unique name (cells' decision 115, its `docs/language/sound.md`); the bytes are the host's.
The library keeps every recording's hash on its page (`hash: sha256:…`, decision 005's attachment), so a piece of the library could name one, and nothing here handed them in: such a voice rendered silent.

## Decision

1. **A cells text's recordings are found where it is rendered** (`soundRefsOf`, `recordingFor`, `src/core/cells/sounds.ts`): each `s=sound(…)` the text writes, to a WAV of the library by its hash, or by a name one recording alone has (its page's name, `…/kick`, or its title's slug); a URI, a name two recordings share, a recording that isn't a WAV and one not found each said in words.
2. **Their files are handed to cells' worker** (`soundsFor`, `src/app/cells-sounds.ts`; `sounds` on the worker's `render` and `through`), read there as cells reads a WAV (`readWav`) and given to its render (`pieceAudio`'s `sounds`); a file it can't read is said with what cells says.
3. **Everywhere a cells text is rendered**: a cells page heard or rendered into a recording, and an instrument of cells a score is performed through (decision 069); what wasn't found is said beside what cells said, and its voice is silent, as cells plays it.

## Why

- **By hash first**: a recording's hash is what its page already keeps and what cells names, so a piece names exactly those bytes, wherever the page moves.
- **By name too**: a piece written by hand reads better with `sound(kick)`, and cells takes a unique name; two recordings of one name are refused rather than guessed.
- **In the worker**: the decoding and the render stay off the page's thread, as every render does (decision 039).

## Why not the others

- **The recording inline in the piece** (cells' ` ```sound ` fence, base64): a copy of the bytes in every piece that plays them, which the library keeps once already.
- **Every recording handed in on every render**: a library holds thousands; a piece names a few.

## Consequences

- `src/core/cells/sounds.test.ts`: the references a text writes, each found by hash or name or refused in words, a render sounding with the recording handed in and silent without it.
- `tools/cells/e2e.mjs`: a piece naming the tone it rendered, by that recording's page's name, rendered with it heard.
- Only what the text itself writes is handed in, not what a fragment it takes (`from`) writes; said here until it is needed.
- Effects on a recording (decision 052's recipe step, bounce, rendition and insert) can now be written in cells over a recording's voice; where a recipe names one is a change to the library's format, the owner's call.
