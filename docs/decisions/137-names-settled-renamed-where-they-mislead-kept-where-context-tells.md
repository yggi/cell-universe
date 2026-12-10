# 137 · Names settled: renamed where they mislead, kept where context tells

**Date:** 2026-12-10 · **Status:** accepted (the owner on cell-universe#141, 2026-12-10) · Builds on [007](007-drivers-engines-transports.md), [067](067-one-playback.md), [080](080-the-clock-followed-led-sent-and-kept-on-a-setup.md) and [092](092-the-editor-and-the-recorder-one-workbench.md) · Closes #141, #102, #127

## Context

The hub's glossary (yggi/music-commons `GLOSSARY.md`) holds every word this project uses differently from its siblings.
Writing them down exposed nine collisions (#141), each with a rename proposed.
A rename costs files, e2e runs, an MCP client's tool names or a format version; it is worth it only where two senses meet where a person reads.

## Decision

1. **The playback bar is `Playback.svelte`** (was `Transport.svelte`), as its state already is (`playback.svelte.ts`).
   - "Transport" stays MIDI's own word where the MIDI sense is meant (its transport messages: Start, Continue, Stop, Song Position); decision 007's byte transport is generic and doesn't block it.
2. **The editor's and the recorders' layout is `Sheet`** (`src/ui/Sheet.svelte`, was `Workbench`), as decision 082 already called it; the better name, though "workbench" for Cell studio is too generic to block the word.
3. **Patch is one sense across the areas, a mutable routing configuration:**
   - a synth's patch (the Circuit Tracks');
   - the MIDI patch, input channels routed to output channels (a setup's `patch`, webmidi's matrix);
   - the audio patch, a setup's set of audio routes.
     A **preset** is a patch's knob positions: a synth patch's macros, a mixer's settings for its audio patch.
4. **A device's parts are its tiers** (Use, Edit, Manage, decision 136): renamed in code (`DevicePart`, `route.part`, `PART_LABELS`) with the device pages' rework (#232), which touches those files anyway; _part_ stays a score's part and a device's section.
5. **Kept, their glossary rows the guard:**
   - `engine: perform`: nothing outside this project reads it; a format version for a hypothetical clash is not worth it.
   - **leader** and **follower**: the clock's, qualified only where the session contract's follower is in the same place.
   - **feature**: a firmware's and a recording's never share a view; renaming the agent's `recording_features` would break its clients.
   - **sibling** ports (`siblings`): a driver's field; the family's sibling projects appear in prose only.
   - **voice**, **seed**, and decision 089's **lamp**, **gauge**, **journal**, **hairline** and **screen** (play-aeiou's screen is its display, another project's).
6. **Mimic is open**: the owner doesn't like the word; a replacement is the owner's to pick (cell-universe#141's follow-up).

## Consequences

- The glossary's rows for transport, workbench, patch, part and preset follow in a companion pull request at yggi/music-commons; decision 126's _hardware family_ and _model_ get their rows there too.
- Decisions before this one keep their words; their own lines say "the hub's glossary" as it was then.
