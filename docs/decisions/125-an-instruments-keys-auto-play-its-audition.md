# 125 · An instrument's keys auto-play its audition

**Date:** 2026-12-09 · **Status:** proposed (the owner, 2026-12-09: "improve the audition mechanism first. conceptually, it belongs behind the same preconditions check as the piano, one can't audition an instrument that has not met the preconditions. it also should show the notes it's playing on the piano naturally. audition interface may even become part of the piano, its auto-play mode … it should just be locked to the current instrument"; and "context actions available on an instrument page: 'use this instrument in a performance' and 'use this instrument in a setup'") · Builds on [049](049-the-seed-and-the-tools-on-it.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md), [122](122-an-instrument-is-played-from-its-page.md) and [123](123-an-instrument-plays-once-its-preconditions-hold.md)

## Context

[122](122-an-instrument-is-played-from-its-page.md) heard an instrument of cells over an audition chosen on its page, beside its preconditions' panel; a Circuit Tracks patch page still had an Audition whose list offered every voice, whether the patch was loaded or not.
An audition is the instrument played, by the score rather than by hand: it has the same preconditions as its keys, and what it plays is what the keys would show.

## Decision

1. **An instrument's audition is its keys' auto-play** (`src/app/PlayPanel.svelte`): offered only once every precondition holds ([123](123-an-instrument-plays-once-its-preconditions-hold.md)), with the list of auditions whose default suits it ([122](122-an-instrument-is-played-from-its-page.md)); the head's Hear is the same, offered only then.
2. **It plays on this instrument alone**: the voice its provider names once ready (`Playable.voice`): an instrument of cells' own, or the synth of the Circuit Tracks that holds the patch, its notes let through as the keys' are; nothing else is offered.
3. **What it plays is lit on the keys** as the readhead passes it, the keys widened to the octaves it reaches.
4. **An instrument of cells' keys show what plays** and its knobs stay beside them; played by hand waits on rendering a note at its knobs (cell-universe#202).
5. **The Circuit Tracks patch page's Audition is gone**; a device's page keeps its Audition of all its voices, being no one instrument.
6. **An instrument is given to a performance** (_Use in a performance_, once ready): a score picked, every part of it on this instrument, its knobs as turned, kept as that score's performance in this browser and the score opened.
7. **A Circuit Tracks patch is given to a setup** (_Use in a setup_): a setup naming a Circuit Tracks picked, a synth chosen, and that synth's load set to the patch ([074](074-a-devices-state-is-its-parameters-with-provenance.md), cell-universe#93), with an Undo. An instrument of cells has no place in a setup until a setup's chain is decided (cell-universe#202, rung 5).

## Consequences

- An audition can no longer be started where it can't sound; what stood in its way is the panel's first lines.
- Every instrument a provider plays gets the same auto-play, keys and lights for nothing more than naming its voice.
- A performance begun from an instrument is kept like one begun on the score, in this browser until saved as a page.
