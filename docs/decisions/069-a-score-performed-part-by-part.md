# 069 · A score performed, part by part

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "investigate 'audition' extended to 'perform', including assigning multiple voices/targets to a Multi-Instrument score").

## Context

An audition plays a score through one target (decision 068); a score of several parts (a bassline, chords, drums) played so puts every part on one voice.

## Decision

1. **A score's parts** are a track's notes on a channel (`scorePartsOf`, `src/core/midi/parts.ts`), named by the track, drums where they are on channel 10.
2. **A Perform block** on a score's page of more than one part gives each part a target or none (`Perform.svelte`), the drums the target last chosen for drums, the rest the one for pitches.
3. **Played together on one clock** (`perform` in `src/app/perform.svelte.ts`, `playParts` in `src/app/player.ts`): cells' parts rendered first, each in the worker, then every recording started at the audio clock's moment and every note sent on `performance.now()`'s, the two read together; one playback (decision 067), looping round the score's length.
4. **Which part goes where is kept in this browser**, by the score's page; a field on the page that carries it is a change to the format, asked in [questions.md](../questions.md).
5. **The seed brings a score of four parts** (`band-a-minor`): the melody, the bassline, the chords and a breakbeat on channels 1, 2, 3 and 10.

## Why

- **A part is what a device plays**: a track or a channel is how a score already says which notes belong together, so nothing is asked of the person but where each goes.
- **Rendered first**: a cells part takes a moment to render and a device none, so starting together means waiting for the slowest.

## Why not the others

- **An assignment in the library now**: it is a format change (AGENTS.md: stop and recommend), and an assignment depends on the devices at hand, which a browser knows.
- **A part split by key range** (a keyboard's split): a track or channel says it already; a split is a processor's.

## Consequences

- `src/core/midi/parts.test.ts`: parts by channel and by track, named.
- The agent's tools don't perform yet: a follow-up once the assignment has a home.
