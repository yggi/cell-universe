# 077 · The clock: followed, led, sent, and kept on a setup

**Date:** 2026-12-07 · **Status:** accepted (the owner, 2026-12-07, on [clock.md](../clock.md)'s questions: "for midi clock: all as suggested, add clock to setup pages") · Builds on [048](048-setups.md), [053](053-jacks-bundles-and-modes.md), [067](067-one-playback.md), [069](069-a-score-performed-part-by-part.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md) and [076](076-the-side-pane-is-four-tabs-of-the-bars-icons.md); changes what goes on the wire and the library's format

## Context

Decision 076 followed each input's MIDI clock and sent nothing.
A setup could declare a route of `signal: clock` (a sync jack's pulses), and nothing knew which device leads or whether a clock got anywhere.
webmidi v0.18.0 sends a clock (`ClockOut`, a window's ticks timestamped, Start, Song Position and Continue, Stop), and cells makes ticks in the same shape (`ticksBetween`).
[clock.md](../clock.md) planned the work and asked six questions; the owner took every recommendation and asked for the clock on setup pages.

## Decision

1. **Words**: this project says **the clock** and **its run** (Start, Continue, Stop, Song Position), and **clock pulses** for what a sync jack carries; never "transport" in MIDI's sense, which is decision 007's here, until the hub's glossary has a row for it (proposed to yggi/music-commons).
2. **Nobody leads until chosen.** The clock the app runs on is a leader (this computer or a device) and the devices that follow it, kept in this browser (`src/app/clock.svelte.ts`); a device heard sending a clock is offered to lead in the MIDI tab, and a setup's page can run the app on its clock.
3. **A device that leads is followed**: its tempo is a performance's (the score's tempo times the ratio that makes it so), and a performance armed on the Performer starts on its Start or Continue and stops on its Stop. Core's follower now also says where the leader's tick 0 fell (`ClockState.origin`), counted from its Start or its last Song Position.
4. **This computer leads by sending**: while something plays in musical time (a performance, or the clock alone from the MIDI tab or the agent), each follower plugged in gets a `ClockOut` whose ticks are on a grid at the playback's tempo, tick 0 at the playback's start (`src/core/midi/grid.ts`), sent on the same timestamps as the notes, Start first and Stop when it stops; a recording or a slot sends nothing. Each follower may have an offset in milliseconds, kept in this browser.
5. **Its impact** (decision 073): the clock and Song Position set a parameter and Start and Continue toggle, so a run is a parameter; Stop is always sent. Choosing this computer to lead asks the person where their allowance asks, and refuses where it never may; an agent is refused rather than asking for it.
6. **A driver says how its device takes and sends a clock** (`Driver.clock`, `src/core/devices/clock.ts`): the MIDI jacks it follows on and sends from, the parameter that switches each (decision 074, with its `initial` value as the device leaves the factory), whether it passes on the clock it follows, its pulse jacks and the parameter that sets their rate, each with its source.
   - The Circuit Tracks: Clock Rx and Tx in Setup View, both on by default, its clock "whatever the source" sent on USB and MIDI Out, 30 to 300 BPM followed, Sync Out at 1, 2, 4, 8 or 24 pulses a quarter note, 2 by default [read in docs: User Guide v3, pp. 85, 104 and 105].
   - The EP-133: MIDI clock off, in or out in system settings, off by default; sync in and out at 1/8, 1/16 or sync24 [read in docs: TE's EP-133 guide, os 2.5, section 14]; the guide names no port per setting, so USB and the TRS jacks are taken alike, and it doesn't pass a clock it follows.
7. **A setup's clock** is kept on its page (`clock: { leader, followers, tempo }`, format version 5, optional and passed by where unknown) and drawn: `clockPaths` (`src/core/setups/clock.ts`) follows it from the leader over every wire that carries it (a MIDI wire from a jack the sender sends a clock on, one passed through a jack's Thru mode, a pulse wire where both ends agree on a rate) and says in words what stands in its way: a switch off or not known (to be said on the device's page), a rate that differs, a tempo out of a follower's range, a device sending its own clock into one that follows (two leaders), a clock coming back into its leader, a follower nothing reaches. The graph lights the wires that carry it and moves along them while it runs.
8. **The agent** reads the clock (`clock_read`), chooses it (`clock_set`) and runs the clock alone or stops it (`clock_run`), each judged by its allowance.

## Why

- **One model for both ways**: a leader and its followers is what a setup's page keeps, what the app runs on and what the agent sets; the app's choice is the current setup's clock, so saving the current setup keeps it.
- **Nothing sent unasked**: a clock starts a device's sequencer, so nobody leads by default, and only what plays in musical time sends a run.
- **The settings are where they belong**: a device's clock switches are parameters of its state (decision 074), assumed as the device leaves the factory until the person says otherwise, so a check can say which switch to turn rather than guess.

## Consequences

- What goes on the wire changes: a clock, Start, Song Position and Continue, and Stop, to the devices that follow this computer while it plays; nothing else.
- A setup page may carry `clock`; a reader that doesn't know it passes it by, so the format stays version 5.
- Not yet: a clock check that sends and hears it back, pulses heard on an audio input or sent from an audio output (its own decision when a device needs it), the app's tempo moving a playback already running, and a sequence's steps on the leader's grid; [clock.md](../clock.md) keeps them.
- `node tools/clock/e2e.mjs` holds the sending, the following and the setup's page.
