# 226 · A patch of another engine heard as a rendition in cells

**Date:** 2027-01-01 · **Status:** proposed, built (the owner, 2026-12-12, on [#279](https://github.com/yggi/cell-universe/issues/279): a patch's file stays its master, cells' text is a rendition; 2027-01-01: "Build it now", before the unit is measured)

## Context

A Circuit Tracks patch is a page with its `.syx` beside it, and until now only a Circuit Tracks played it.
This computer plays cells ([155](155-an-engine-a-device-has-or-this-computer-implements.md)), and cells can write most of a subtractive synth.
Decision [010](010-renditions.md) has a recording made into a device's format whenever it is asked for, never kept as a page; a patch made into another engine's is the same thing.

## Decision

- **A converter** (`src/core/engines/converter.ts`) is declared by an engine's `implementation`: its id, its version, the file format it reads, the engine whose voice it writes. An engine with one is implemented here, so this computer lists it.
- **What it writes is a rendition**: known by the file's hash, the converter's id and version and the key it is made for; kept in memory, never a page of the library. Editing is on the patch's own bytes, and what the editor holds unsaved is what plays.
- **Every parameter is said**: a converter answers which are kept, which are approximated and which are dropped, each in exactly one, with why. The patch's page shows it.
- **The Circuit's** (`src/core/engines/circuit/cells.ts`): oscillators, noise, filter, envelopes, LFOs, the mod matrix, distortion, chorus and the macros where the patch stores them, as one instrument of cells. What a number means in Hz or seconds is `curves.ts`, each curve with its source.
- **A rendition may be made for one key.** cells has no filter that follows the keys ([yggi/cells#1340](https://github.com/yggi/cells/issues/1340)), so a patch played live stands its cutoff as at C4; rendered into samples, each key has its own, exact. Converters chain so: a patch into cells, cells into samples, samples into a sampler's format.
- **A patch's page plays on this computer or on a Circuit Tracks**, chosen above its keys: on the device where one is plugged in, else here.
- **A key played by hand presses every voice an instrument's head mixes** (`mixedVoices`, `src/core/cells/hands.ts`), for any instrument of cells: cells presses a voice, and a mix of them sounded nothing.

## Not done

- **Nothing is compared with a Circuit.** The envelopes' times are the MiniNova's as Novation documents them; the cutoff's, the LFOs' and the depths' curves are a fan's guess. [#60](https://github.com/yggi/cell-universe/issues/60) has the recordings that replace them, and then the version is raised.
- **Left out**: the filter's key following live, ring modulation and the EQ (asked for in yggi/cells#1340), velocity on anything but the level, an LFO's delay and slew, envelope 3's delay, the modulation of an index, a sync or a rate. The 16 digital waves have no published shape: a saw stands in.
- **Macros don't turn live**: they are written where they stand, and an edit is heard from the next key.

## Consequences

- Measured on cells v0.44.0 in Node, one thread: 128 of Web Tracks' 128 patches render with nothing refused; a 4-bar bass and chords at 120 BPM in 0.7 to 1.4 s of its 8 s.
- The initial patch at C4 is 0.1 cents off 261.63 Hz and −26 dBFS over its first half second.
- A library of hundreds of patches adds as many voices to choose from; they stand in a group of their own, after cells' instruments.
