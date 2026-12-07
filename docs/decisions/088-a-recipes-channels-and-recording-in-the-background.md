# 088 · A recipe's channels, and recording in the background

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "go ahead with 116 and 117. format change accepted. any chance we can anticipate more stuff on the recipe and cover it already, avoiding churn as they come one by one? or is this dangerous YAGNI and we should only build what we actually need? investigate and try to find a middle ground. split out the background recording and generalize the record architecture in prep for 115. consider multiple recording devices, multichannel recording.") · Amends [086](086-stereo-kept-folded-or-split-and-a-rolling-buffer.md)'s bounce-only fold and [024](024-record-is-previewed-until-armed.md)'s recorder

## Context

Decision 086 folded a stereo recording or took a side only in a bounce, since a recipe had no word for it (#117); a recipe that wanted mono had to become a file.
Each recipe key had come one format at a time (effect in 5, curves and envelope in 6), each with its own gate in the reader.
Record took one take from one input at two channels at most; background recording (#116) and the sample recorder (#115) both need any input, several at once, and more channels than two.

## Decision

1. **Format 7: a recipe's `channels` and `pan`** (`src/core/format/library.ts`): `channels` is `mono`, `left`, `right` or a list of the recording's channels by number from 1 (1 to 64, none twice); absent, every channel plays. `pan` (−1 to 1) says where `mono` listens, and is a problem with anything else. A rendition picks them first, then mixes what is left to mono; a bounce keeps what is picked (`pickChannels`, `src/core/audio/stereo.ts`; `RENDITION` 3). The editor's Channels menu writes them, keeping the edit a recipe; a recording of more than two channels offers each channel and each pair.
2. **One table of recipe keys** (`RECIPE`): each key a row with what its value is and the format that brought it, one check for all, so the next key is a row, its step in `render.ts` and its words in `recipe-changes.ts`.
3. **Deferred, with why**: loop points, a root note and a tune (what a sampler does when it plays, not an edit; nothing writes them to a device yet, decision 004); time-stretch and pitch-shift (no engine here, and cells has none); a chain of effects (cells' to say, decision 052); slices in a recipe (a chop makes files, decision 082); polarity and DC removal (nobody has asked).
4. **An input opened alike for every recorder** (`src/web/recorder/input.ts`): any device by its id, up to the channels asked (32 at most), in an AudioContext of its own at its rate; the capture worklet stamps each block with its frame in that context, so a worker can start on a frame shared with other inputs.
5. **A WAV written as it is recorded** (`src/web/recorder/wavfile.ts`): one sync-handle writer for the take worker and the background worker, flushed each second, its header written on close.
6. **An input's tracks** (`src/core/audio/tracks.ts`): one channel a mono track, two a stereo one, more each a mono track; a driver may name and pair them (`recordTracks`); each track a file of its own, so a 3-hour take of 14 channels stays under a WAV's 4 GiB.
7. **The LiveTrak's USB tracks**: at its 14 (L6max) or 12 (L6) channels, each mono input, each stereo input a pair, then the master's pair (read: Zoom's L6 and L6max operation manuals, "Using as an audio interface"; not yet seen on hardware).
8. **Background recording** (`src/web/recorder/background.ts`, `background.worker.ts`, `src/app/background.svelte.ts`, `src/app/side/BackgroundRecord.svelte`): up to 4 inputs ticked in the audio tab (the choice kept in this browser), 24-bit by default or 32-bit float, running whatever the person opens for up to 3 hours or less where a file would pass 4 GiB; every input starts on one instant 250 ms ahead, each by its own context's clock; a meter per channel, the room left from the browser's estimate with a warning under 10 minutes; the bar's audio icon red with its clock while it runs. Stopped, each track a recording page in `recordings/<title>/`, more than one a multitrack bundle with a mix (decision 084), all one change with one Undo; a reload leaves its files in OPFS, offered again to keep or drop.

## Why

- **The mechanism, not the guesses**: a key one row and one step makes each later key cheap, so no key is added before someone needs it; `channels` is one key general enough to cover a fold, a side and a multichannel take's tracks at once.
- **A pick by number** because a multitrack's channels come from interfaces of 4, 12 or 14, and a recipe that names `[5, 6]` keeps a pair without a file.
- **A file a track**: a single WAV of 14 channels at 48 kHz 24-bit passes 4 GiB in 35 minutes; a stereo track's file holds 3 hours at 48 kHz, even as 32-bit float, and at 96 kHz the take stops at about 2 hours (24-bit) or 93 minutes (float) and says so.
- **Each input its own context**: browsers give no context two devices; aligning by each context's clock is good to a block (about 3 ms) at the start, and the clocks drift apart over hours (#129).

## Left

#115 (the sample recorder's sheet, on these inputs and the rolling buffer), #118 (stereo beyond the editor, cells), #129 (inputs drifting apart over a long take), #130 (keeping a long take without reading it whole), #131 (pairing a generic interface's channels by hand).
