# 067 · One playback

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "unify the 'play' and 'audition' mechanisms", "looping playback, readhead"; "I want to be able to see what I hear: … device audio icon in header, with popup with switchable audio widget of system default out").

Amended by [076](076-the-side-pane-is-four-tabs-of-the-bars-icons.md) (2026-12-07): the output and the picture of what is heard are in the side pane's audio tab, opened by the bar's speaker, rather than a popover.

## Context

The app played in six ways that knew nothing of each other: a recording's WAV (`audio.ts`), a score's notes (`player.ts`), an audition's own state, cells' `heard`, Record's `playing`, a slot on a device's speaker.
Two could sound at once, none looped, and only the score's view and the sample editor showed where they were.

## Decision

1. **One playback** (`src/app/playback.svelte.ts`): whatever plays is one thing at a time, said by a key (who started it), a title, where it is heard, the page it plays, what kind it is (a recording, notes, a render, a slot, a performance) and its length; starting another stops it.
2. **Each player begins there** with a handle (stop, where it is, its length, when it ends, looping on or off): `audio.play` for a WAV, `player.play` and `playParts` for notes, a device's slot (`devices.audition`); cells' `heard` is read from it.
3. **A loop is the person's**, for what plays and what plays next: a WAV by its source's `loop` (its end a score's length where it is a render, `loopEnd`), notes by the lookahead scheduling lap after lap.
4. **The readhead is read from it** (`playback.at()`, `fraction()`), a lap folded back: the shell's bar (`Transport.svelte`) shows what plays, where, a bar filling, its time, a loop and a stop; a view's own (`Readhead.svelte`, the score's roll) reads the same.
5. **A render being made is said** (`playback.prepare`) on its button and in the bar until it begins.
6. **What is heard is seen** from a speaker in the bar (`Listen.svelte`, `src/app/listen.svelte.ts`): the output everything the app plays goes to, chosen there (decision 046), and a picture of what is heard, a level, a scope, a spectrum, a waterfall or a tuner, kept in this browser; seen from the app's output, or from a device's audio input, where the sound a device makes of the notes sent to it comes back (the device played to first where it has one); an input only looked at, never sent on; nothing listened to while it is closed.

## Why

- **One at a time** is what a person expects of a library's play buttons, and a stop in one place stops it wherever it was started.
- **A loop and a readhead once**, not per view: an audition, a score, a recording and a performance loop the same way.

## Why not the others

- **A transport with a position to seek**: a score's notes and a device's slot can't be sought alike; a seek is a view's (the sample editor's region) until one is wanted across them.

## Consequences

- `playParts` is the one scheduler of notes: one part (`play`) or many (decision 069).
- A slot on a device's speaker shows in the bar with its time and no length, and is silenced from its stop.
- Opening a device's input asks the browser for it, as Record does.
