# 089 · The sample recorder: one sheet over a rolling buffer

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "go ahead with 115 now, the reworked sample recorder"; #115 quotes the ask: "single non-scrolling modal, generalized edit-view consolidated with record page. one waveform, filling an ephemeral rolling buffer when not armed, previewing it in the waveform and triggers/slices. while still in the buffer, a slice can be selected and saved manually. when armed, triggered slices and a safety zone around them are kept automatically, with the rolling buffer running again after the last take. gentle visual warning when signal runs out of the buffer. direct record effectively has an infinite buffer, never dropping anything between triggers, just slicing based on the triggers.") · Amends [024](024-record-is-previewed-until-armed.md) and [031](031-takes-are-saved-as-they-end.md); builds on [086](086-stereo-kept-folded-or-split-and-a-rolling-buffer.md)'s rolling buffer and [088](088-a-recipes-channels-and-recording-in-the-background.md)'s inputs

## Context

Record was a scrolling view: a transport, a deck of sliders, the take under way drawn only while one was kept, then the takes.
Previewing showed nothing of what had sounded; a sound missed before arming was gone.
Decision 086 put the rolling buffer in core; nothing used it.

## Decision

1. **One session in core** (`Sampler`, `src/core/audio/sampler.ts`): every block into the rolling buffer and into a take machine that is never armed (the spotter), so every slice the trigger and the release find is named by its frames whatever the mode. By the mode, what to write:
   - **preview**: nothing; a slice still in the ring kept by hand with its margin (`hand`);
   - **armed**: each slice from its margin before its first frame to its margin after its end, written as it comes; a slice whose margin reaches back into the last take's joins it, so a take closes only a margin and a pre-roll after its end; the ring runs on;
   - **direct**: one take from now until stopped or its length, written as it comes, so it is longer than the ring when it needs to be; each slice that starts in it a cut;
   - armed with no trigger is direct, as before.
2. **The worker is I/O around it** (`recorder.worker.ts`): the files through the one writer (decision 088), the ring's peaks posted for the picture at most 30 times a second, the slices whenever they change, a slice's frames sent to be heard.
3. **The ring is bounded by memory**: 30 s by default, 5 to 300 s, shortened to fit 128 MiB of 32-bit floats (174 s of stereo at 96 kHz); the margin 250 ms by default, 0 to 2000 ms; 64 slices remembered past the ring at most.
4. **One sheet that never scrolls** (`src/app/SampleRecorder.svelte`), in the editor's `Expand` (decision 079): small on the Record view, large on a tap or from the palette's "Sample recorder". One picture: the ring's newest seconds, its oldest quarter shaded amber, each slice over it held (grey), soon let go (amber, its seconds left), let go (faint) or kept (green), the take under way red; the meter beside it. A strip of the slices, tapped or chosen by the arrows. Three tabs: the input, the trigger (gain, trigger, release, margin, pre-roll, length, the ring's length) and what was kept. Its foot the keeping: Arm, Record, Keep (the chosen slice), Hear, the monitor; A, R, K, H and M.
5. **A direct take's slices are its cuts**: kept with its page as the cuts its row in Record and its editor open with (`src/app/editor/seeds.ts`), for this visit; the editor's own cuts kept with them as they change. Not written to the page: a cut is the editor's until the person chops.
6. **Record's own layout retired**: the view is the recorder's picture and the session's takes; the agent's takes (decision 063) run through the same session.

## Why

- **The spotter apart from the keeping**: one machine for what is heard and one rule for what is kept, so preview, armed and direct draw the same slices and differ only in what they write.
- **Written as it comes, not read back from the ring**: a slice longer than the ring, or a direct take of minutes, is never lost to it.
- **A margin and a pre-roll before closing**: a take can only join the next slice if it is still open when that slice starts; waiting that long is the least that makes margins that meet one take.
- **Cuts for this visit, not the format**: a direct take's slices are a suggestion to chop; writing them to the page would be a format change for something the person decides on next.

## Left

#130 (a long take kept without reading it whole) applies to a long direct take too.
