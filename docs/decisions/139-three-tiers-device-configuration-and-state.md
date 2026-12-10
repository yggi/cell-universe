# 139 · Three tiers: what a device is, how things are configured, the state they are in

**Date:** 2026-12-10 · **Status:** accepted; its checks and the probe's parts built in #242, a preset's page (§4) and `checkTier` (with #232) to come (the owner, 2026-12-10: "engine/driver - patch/route - macro/preset; use (loosely macro-tier) - edit (loosely patch-tier) - manage (loosely engine-tier)"; "split clock, path is wire, run is sound … sound check and clock check are part of the interplay-check tier. device, wire, interplay"; "the probe itself should be split into parts that do one thing each"; "3 tiers with 3 sets of words, by context and application") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md), [098](098-a-setup-checked-in-three-tiers-each-evaluated-captured-and-verified.md), [101](101-a-device-probed-evaluated-captured-and-verified.md), [109](109-checks-one-page-of-declared-checks.md), [134](134-a-compact-page-head-its-tiers-and-a-face-full-screen.md), [136](136-the-nag-lists-first-round.md) and [137](137-names-settled-renamed-where-they-mislead-kept-where-context-tells.md)

## Context

The app grew several ladders separately: a device's parts (Use, Edit, Manage, decisions 134 and 136), a setup's checks (Connection, Routing, Clock, Sound and Device, decisions 098 and 109), the impacts an action has (decision 073) and the keys of a setup's page.
They are one ladder: how deep a change goes, how hard it is to undo, and how safe it is in front of an audience.
Two checks straddled it: Connection held both the devices online and their wires, and the Clock both its path and its run; the device probe did everything to one device at once.

## Decision

1. **Three tiers, each with its words by context:**

   | Tier                     | In a device's code and pages                                        | In a setup                          | In its checks                                                                           | Its impacts (073)           |
   | ------------------------ | ------------------------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------- | --------------------------- |
   | **What it is**           | **Manage**: its engine and driver, firmware, backup and restore     | its **devices**                     | **Device**: every device present, the one it claims to be, on the firmware assumed      | destructive, transformative |
   | **How it is configured** | **Edit**: patches, its jacks' MIDI and audio                        | its **routes**, `patch` and `clock` | **Wire**: every cable, MIDI path, audio route, clock path and chain where it should be  | persistent                  |
   | **The state it is in**   | **Use**: macros and presets, play, audition, record, start and stop | its **loads** and **controls**      | **Interplay**: everything reacting and sounding as expected, the clock's run heard back | trigger, toggle, parameter  |
   - Manage's words are engine, driver and device; Edit's patch, route and configuration; Use's macro, preset and state (decision 074's sense: its parameters' values).
   - _Choosing_ among what is stored is Use (a program change recalling patch 6, scene B); _changing_ what is stored is Edit or Manage. The tier follows how deep a change goes, not what it touches.

2. **A setup's checks are Device, Wire and Interplay**, run in that order; Verify still stops at the first that warns, since nothing is wired without its devices and nothing sounds without its wires.
   - Today's checks move: Devices and wires split into Device (online) and Wire (checked); What this computer hears, Audio routes and Chains into cells to Wire; Who leads splits, its path to Wire and its run heard back to Interplay; Voices and Through a chain to Interplay.
3. **The device probe is split into parts that do one thing each**, each in its tier:
   - Device: its identity asked (the inquiry), its firmware, its role found (instrument, effect, control);
   - Wire: the channel it listens on, whether a signal passes through it, where it is heard;
   - Interplay: its programs switched, its CCs swept, its latency, its gain through it.
     A device's profile is what its parts captured; a part is run alone or with the others.
4. **A preset is a page over its patch** (decision 137): a synth patch's macro positions, as a mixer's settings are, so the Circuit Tracks' macros are kept as the L6max's presets are (#220's item 3).

## Consequences

- The Checks page's tiers and their captures are rebuilt to this, with no format change: the routing map and a device's profile keep their pages and schemas, a profile what its parts captured, a run of some parts kept over the rest; reading a capture kept under the old tiers is optional (the owner, 2026-12-10), and nothing old needed it.
- The code's device `part` becomes `tier` with #232 (decision 137), its check `tier` saying `checkTier` where both meet.
- A setup's page lays its tables out by tier (#233); a device's jack pages are Edit's (#232); allowed ranges and limiters are Interplay's watch over a preset (#234).
- Built in #242: the probe's parts are who it is, where it is heard, its programs and its CCs; its latency and its gain through it are measured by the plays where it is heard and said in Interplay; the programs played alone are heard against one play on its channel first. _Interplay_ is a new word here; its row goes to the hub's glossary with this decision (the charter's rule 11).
