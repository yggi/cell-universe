# 123 · An instrument plays once its preconditions hold

**Date:** 2026-12-09 · **Status:** proposed (the owner, 2026-12-09: "every (playable) instrument should have a piano here to play it. same for circuit tracks instrument: it can't be played locally, but we can run it on the device, and we know if it is running: so 'connect circuit tracks' when not connected, 'load into synth 1/synth2' when this instrument is not loaded, a piano to play it when it is. one general mechanism for all instruments. check the preconditions, play when satisfied. should be aligned with setup") · Builds on [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md), [106](106-the-matrix-whole-keys-outputs-profiles-and-the-clock-heard-back.md) and [122](122-an-instrument-is-played-from-its-page.md)

## Context

An instrument on a device (a Circuit Tracks patch) could be loaded into a synth from its page's head, but whether it was loaded, and what stood in the way of playing it, was said in a line of prose, and nothing on the page played it.
[122](122-an-instrument-is-played-from-its-page.md) made an instrument of cells' page play it; the owner asked for the same on every instrument, by one mechanism.

## Decision

1. **A provider says how a page is played** (`playables` in `src/app/contrib/types.ts`): its preconditions as lines, each a verdict on [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md)'s wheel (clear, look, warn) and the fixes the page runs for it, and once every line is clear, its keys: where a note goes and between which two notes.
2. **One panel draws every instrument's** (`src/app/PlayPanel.svelte`, the block `play`): the lines with their fixes, then webmidi's keys ([106](106-the-matrix-whole-keys-outputs-profiles-and-the-clock-heard-back.md)'s keyboard), whatever is held let go as the keys go away; it names no provider.
3. **A page loaded into a device's part is read one way** (`loadableReadiness`, `src/core/perform/readiness.ts`, pure): MIDI open in this browser (_Connect MIDI_), the device plugged in (_Connect the Circuit Tracks_), a part holding the page (_Load into Synth 1 / Synth 2_, and _Read what they play_ where that isn't known), notes allowed by the person's allowance ([073](073-every-action-has-an-impact-and-each-actor-an-allowance.md); _Allow this visit_ where it asks); it plays on the first part that holds it, on that part's channel.
4. **The Circuit Tracks patch page is its first**: its fixes are the device's own (its working memory's load, kept first as before), its keys two octaves from C3 on the synth that holds it; the head's _Load into Synth_ is offered only once a synth holds it, to load it again as edited.

## Consequences

- An instrument of another device whose parts load a page states its own parts and reuses the lines; one that plays at once (cells') says none.
- A setup's sound tier ([098](098-a-setup-checked-in-three-tiers-each-evaluated-captured-and-verified.md)) can say a voice isn't ready in the same lines, and a setup's `loads` is the same precondition kept; neither is wired yet (cell-universe#202).
- A cells instrument's keys wait on rendering a note at its knobs (cell-universe#202, rung 3).
