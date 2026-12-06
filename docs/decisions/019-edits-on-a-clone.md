# 019 · Edits on a clone: an edit is a new page beside the original, the same file, its own recipe; overwriting is a choice

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05: "non-destructive editing, on a clone by default. overwriting is a deliberate choice"; "advanced sample editing", cell-universe#9).

## Context

A recording's `recipe` (decision 010) already edits without touching its file: trim, gain, fades, reverse, normalise, applied when a rendition is made.
It was written by hand; the app only showed it.
The owner wants editing that never loses the original unless asked, and editing beyond a recipe typed in a page.

## Decision

- **The editor** (`src/app/SampleEditor.svelte`) drafts a recipe on the waveform:
  - the trim by its two handles (dragged, or a tap moving the nearer one), the arrow keys moving the start;
  - fades and the trim in milliseconds, gain by a slider (−24 to +12 dB), reverse and normalise as switches;
  - zoom to the selection and back;
  - the draft heard as it will sound (rendered at the file's own rate), the original beside it.
- **Saving makes a clone** (`src/core/library/editing.ts`, `editPage`): a new page in the original's folder, every key of the original kept, the edit's title and recipe, `source` the original's page link, the same attachment; the original's text is not changed.
- **A bounce** (`bouncedPage`) is a clone with a file of its own: the draft rendered mono, at the file's rate or another and at a depth chosen, 32-bit float by default ([decision 029](029-a-bounce-chooses-its-rate-and-depth.md)), written beside it, its hash and audio keys from the new file, no recipe.
- **A chop** (`slices`, `slicePages`) cuts the kept stretch at the cuts placed on the waveform: a clone per slice, numbered, each with the draft's edits within its stretch.
- **Overwriting the original's recipe** (`withRecipe`) is offered apart, in the warning colour, and asks first: its file is never touched, but whatever holds it plays the new edit.
- **Identity** (docs/format.md): a recording is its hash and its recipe; two pages with the same hash and the same recipe are one item kept twice, an edit with a recipe of its own is not.

## Why

- A clone that shares the file costs a page, not a copy of the audio, and keeps the edit undoable by deleting a page.
- A bounce is there for where a recipe can't follow: a device takes a file, and an edit that is final can stop depending on its original.
- Naming identity by hash and recipe is what makes a clone an item of its own rather than a duplicate to clean up.

## Consequences

- A clone depends on its original's file: deleting the original's attachment breaks its clones; a bounce does not.
- Editing beyond the recipe's steps (pitch, time stretch, a filter) would add rendition steps, bump `RENDITION` and regenerate the vectors (decision 010).
- Checked in Chromium at 1440 × 900: a handle dragged, gain and reverse set, the edit heard, saved as a clone, chopped in two, bounced; the library shows no item kept twice.
