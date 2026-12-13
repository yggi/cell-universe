# 163 · A sequencer's page: its clock and its sequences

**Date:** 2026-12-13 · **Status:** accepted, built (the owner, 2026-12-13: "revisit Start-Stop as 'Sequence': onboard project-scene-pattern, the device's own clock, arpeggiators"; on its plan's second step: "go ahead with step 2") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [147](147-a-devices-pages-in-four-tiers.md) and [160](160-an-instrument-is-played-on-one-widget-its-audition-a-duet.md)

## Context

A device with a clock had Use › Start-stop: its run started, stopped and continued while this computer leads it.
What a sequencer plays of its own (a Circuit Tracks' projects, scenes and patterns, its arpeggiators) had no place on its page, though its projects are already read from its SD card and their patterns kept as scores.

## Decision

- **Use › Sequence replaces Start-stop on a device** (the `sequence` block, `device/Sequence.svelte`): its clock first (`Run.svelte` as it was), then its sequences, then what of it isn't read yet. This computer keeps Start-stop, its own clock and nothing else; an old `control/run` address moves to `control/sequence`.
- **A driver says how it sequences** (`Driver.sequencer`, a layer's `gives`, one per driver): its units largest first (`Project`, `Scene`, `Pattern`), the format of the pages that keep its largest, where that was read, how they come into the library, and what isn't read yet.
- **Its sequences are the library's pages of that format**, each a link: a project opened shows what it holds, its patterns as scores to audition or perform (decision 160).
- **What isn't read is said, not guessed** (decision 004): the Circuit Tracks' scenes and their chains, its arpeggiators and the project it plays now wait for a source that documents their bytes.

![The Circuit Tracks' Sequence page, a project imported from its SD card](163/sequence.png)

## Why

- **Start-stop was a clock without what it clocks**: a sequencer's run is only half of it; the other half is what it holds.
- **Declared by the driver**: the page needs no Circuit Tracks of its own; another sequencer (EP-133's projects) says its units and its format, and the same page shows it.

## Next

1. A Circuit Tracks' scenes and arpeggiators read, once a source documents them (a Components recording).
2. The project it plays now, its pattern and scene, followed live where it sends them.
