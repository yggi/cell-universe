# 067 · One playback

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "unify the 'play' and 'audition' mechanisms", "looping playback, readhead").

## Context

The app played in six ways that knew nothing of each other: a recording's WAV (`audio.ts`), a score's notes (`player.ts`), an audition's own state, cells' `heard`, Record's `playing`, a slot on a device's speaker.
Two could sound at once, none looped, and only the score's view and the sample editor showed where they were.

## Decision

1. **One playback** (`src/app/playback.svelte.ts`): whatever plays is one thing at a time, said by a key (who started it), a title, where it is heard, the page it plays, what kind it is (a recording, notes, a render, a slot, a performance) and its length; starting another stops it.
2. **Each player begins there** with a handle (stop, where it is, its length, when it ends, looping on or off): `audio.play` for a WAV, `player.play` and `playParts` for notes, a device's slot (`devices.audition`); cells' `heard` is read from it.
3. **A loop is the person's**, for what plays and what plays next: a WAV by its source's `loop` (its end a score's length where it is a render, `loopEnd`), notes by the lookahead scheduling lap after lap.
4. **The readhead is read from it** (`playback.at()`, `fraction()`), a lap folded back: the shell's bar (`Transport.svelte`) shows what plays, where, a bar filling, its time, a loop and a stop; a view's own (`Readhead.svelte`, the score's roll) reads the same.
5. **A render being made is said** (`playback.prepare`) on its button and in the bar until it begins.

## Why

- **One at a time** is what a person expects of a library's play buttons, and a stop in one place stops it wherever it was started.
- **A loop and a readhead once**, not per view: an audition, a score, a recording and a performance loop the same way.

## Why not the others

- **A transport with a position to seek**: a score's notes and a device's slot can't be sought alike; a seek is a view's (the sample editor's region) until one is wanted across them.

## Consequences

- `playParts` is the one scheduler of notes: one part (`play`) or many (decision 069).
- A slot on a device's speaker shows in the bar with its time and no length, and is silenced from its stop.
