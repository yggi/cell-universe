# 121 · A recording's head plays at once, its whole made behind it

**Date:** 2026-12-09 · **Status:** proposed (the owner, 2026-12-09: "can we just keep a local rendition for all (short) recipes? like a thumbnail cache? or even better: for the e.g. first second of every recording? so we can start immediately, have some time to heat up everything and do not waste space?") · Builds on [010](010-renditions.md), [030](030-peaks-are-kept-beside-the-library.md) and [120](120-each-slice-a-card-of-its-own.md)

## Context

[120](120-each-slice-a-card-of-its-own.md) made each card's sound ready before its tap, but only once the editor had rested a moment: a tap before then, or on a recipe just changed, still waited for the whole render and its decode.
A rendition of every recipe kept whole would start at once but costs a file as long as its sound for each, most never heard twice.
A sound's first second is enough to hide the rest's render: on a tablet a take of minutes renders and decodes in well under a second.

## Decision

1. **A head is a recipe's first second** (`HEAD_SECONDS`, `src/core/audio/heads.ts`), at the rate and channels the editor hears it at, sample for sample what the whole one's first second is (its test holds it within a 16-bit step).
2. **Most heads are made, not kept**: from the channels the editor has read, rendered only as far as the head reaches (a little past it, for the resampler's window), so a trim, channels, an envelope, a fade in, a gain and a resample cost a second's render, a few milliseconds.
3. **A head the whole is needed for is kept**: a normalise (the whole one's peak), a reverse (the head is the end), an effect (cells' render) and a fade out begun inside the head; when such a whole is made, its first second goes to the library's hidden `.heads/`, by the file's hash and the recipe as heard, 16-bit, so the next time it is heard it starts at once.
4. **What is kept is held to a budget**, 64 MiB, the least recently played let go first, indexed in `.heads/kept.json`; like `.renditions/` and `.peaks/` it is a cache, never synced, deletable at any time.
5. **A tap plays at once**: the whole when it is made, else the head, whose whole is made after the frame the tap lands in and takes over where the head ends on the audio clock (`playHead`, `src/app/audio.ts`); a whole later than its head holds the playhead at the head's end until it comes; a sound no longer than its head is its own whole.
6. **The editor heats up as it opens**: every card's head made (or read) first, one at a time, then their wholes as [120](120-each-slice-a-card-of-its-own.md) made them.

## Consequences

- A tap's first sound no longer waits on the length of the take, only on a second of it; a change to a recipe is heard at once too.
- The splice is seamless only because the head and the whole are the same samples: a change to how a rendition is made changes both, and the test of their equality catches one that changes only one.
- `.heads/` is a third hidden folder a SilverBullet space opened on the library may need in its ignore list.
- A tap into a slice past its head's end (on the waveform, a second in) waits for the whole, as before.
