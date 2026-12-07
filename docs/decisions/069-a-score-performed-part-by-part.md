# 069 · A score is performed, in one place

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "investigate 'audition' extended to 'perform', including assigning multiple voices/targets to a Multi-Instrument score"; then "one general and powerful perform mechanism for scores, not 3 half-assed ones … probably best as an 'add voice' per part … make these performance-presets save-able, like a snapshot or the preset/scene of the livetrak mixer … transpose … full range with smart defaults").

## Context

A score's page had three ways to play it: the score view's Play (one MIDI output or the browser, a tempo and a swing), an Audition (the score through one target, by octaves) and a Perform block (each part on one target).
Each did part of the job, and none kept what it did.

## Decision

1. **A score is played one way, its performance** (`Performer.svelte` in the score view, `perform` in `src/app/perform.svelte.ts`): play and stop, the loop, a tempo, a swing, the whole moved by an interval, and each part on its voices; the roll's readhead the one playback's (decision 067); the score's page has no Audition and no Perform block beside it.
2. **A part is a track's notes on a channel** (`scorePartsOf`, `src/core/midi/parts.ts`), named by its track where there are several, drums where they are on channel 10.
3. **A part takes as many voices as are added to it** ("+ voice"), each a target (decision 068) moved by semitones of its own; a part with none is off; a part's first voice is named for its range (below E3 a bass, from C4 a lead or keys, between a pad, drums a kit) among the kind last chosen.
4. **A transposition is chosen by interval** (`src/ui/Transpose.svelte`): octaves, a fifth and a fourth either way as steps, a semitone either way, the interval named in words; per voice a list, the steps first, then every semitone two octaves either way; drums keep their keys.
5. **Every voice starts on one clock** (`playParts`, `src/app/player.ts`): cells' voices rendered first, each in the worker, then their recordings started on the audio context's clock and every note sent on `performance.now()`'s, the two read together; looping round the score's length; changed while it plays, it plays again as changed.
6. **What a score's page was last performed as is kept in this browser**, by the page.
7. **A performance worth keeping is a page** (`performanceFrontmatter`, `src/core/perform/performance.ts`), as a mixer's preset is (decision 056): a processor of events whose engine is `perform`, its source the score, its `parameters` the transposition, tempo, swing, loop and its voices (a part, a target, semitones); kept from the score's page, recalled from its list there, and its own page performs the score as kept, changed and kept back with an Undo.
8. **An instrument's and a device's page audition with the same engine**: the library's auditions each played with every part on the voice chosen, moved by an interval.
9. **A kept performance relates to what it plays on** (`edgesOf`, `src/core/library/relations.ts`): each voice's id that names a page (a device's voice its device, an instrument its page) is a derived edge `voices`, shown as "Plays on" on the performance and "Performances on it" on the device or instrument.
10. **An agent performs a score as the person does** (`src/app/contrib/agent-perform.ts`, decision 057): `score_parts` reads a score's parts, the voices there are, its last performance and those kept; `perform_score` performs a score as last performed or a kept performance, changed by voices, a transposition, tempo, swing and loop given; `stop_playing` stops what plays; `keep_performance` keeps one as a page, a change in the one history (decision 062). Only notes reach a device (decision 020).
11. **The seed brings a score of four parts** (`band-a-minor`): the melody, the bassline, the chords and a breakbeat on channels 1, 2, 3 and 10.

## Why

- **One place**: playing a score is choosing where each part sounds, how it is moved and how fast, so the controls belong together, and a play button apart from them only plays it less well.
- **Voices added, not a matrix**: a score has a few parts and a library many targets; a part's few voices read at once, where a grid of every part against every target is mostly empty.
- **A preset as a page**: it is the mixer's precedent, so a performance is linked, listed, tagged, copied and undone as every page is, and needs no new kind or key.
- **Targets by their ids** (`devices/circuit-tracks#synth2`, an instrument's page, `browser`): a kept performance whose device is away says so on the voice and plays the rest; the page in an id is enough to relate them, so the ids stay as they are and no link is written that a missing device would make a problem of the library.

## Why not the others

- **A field on the score's page**: a score is a file of its own, often imported, and one score may be performed many ways.
- **A part split by key range** (a keyboard's split): a track or channel says it already; a split is a processor's.

## Consequences

- `src/core/perform/performance.test.ts`: a performance kept as a page and read back, what isn't one passed by, a transposition named.
- `src/core/midi/parts.test.ts`: parts by channel and by track, named.
- `tools/seed/e2e.mjs` performs the band: its first voices, a part off, a voice added an octave up, the whole a fourth up, looped, the bar and the picture of what is heard, kept and performed from its own page.
- `src/core/library/relations.test.ts`: a kept performance's voices as edges to its device and instrument, this browser and a device not in the library none.
- `tools/mcp/e2e.mjs`: the band's parts read by the agent, a wrong voice said, the band performed on this browser a fifth up and looping, the bar saying so, stopped, kept as a page and performed from it, the bass instrument's page relating it.
- `docs/format.md` names the engine `perform` and its parameters.
