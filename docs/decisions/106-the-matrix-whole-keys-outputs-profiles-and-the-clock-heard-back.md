# 106 · The matrix whole: the keys, its outputs, device profiles; and the clock heard back, its pulses heard and its leader's grid followed

**Date:** 2026-12-08 · **Status:** accepted (the owner, 2026-12-08, on cell-universe#143: "an on-screen keys row" and "the whole profile"; and "wrap it up with 105") · Builds on [074](074-a-devices-state-is-its-parameters-with-provenance.md), [080](080-the-clock-followed-led-sent-and-kept-on-a-setup.md) and [095](095-this-computer-leads-a-run-and-routes-midi-through-webmidis-matrix.md); a device page may carry a new optional key, and a patch may cross from the computer

## Context

Decision 095 built the patch with the clock row and the inputs; cell-universe#143 kept what it left.
Panels as rows meant little here: the only panels are drivers' remote controls, which already play their own device, and a face's controls mean nothing to another device.
webmidi's `DeviceProfile` (drum map, bend range, MPE, latency) had no home, and the clock kept a per-device offset in this browser that was webmidi's latency by another name.
cell-universe#105 kept what decision 080 left: a clock check that hears the clock come back, bounded at 90 of 96 ticks within 2 s; pulses heard and sent; and the leader's grid, followed by what plays, a sequence and a take, with the offset measured rather than said.

## Decision

1. **This computer's keys are a row** (the owner, in place of panels): webmidi's `Keys` in the MIDI tab, played with a pointer, passed on as the patch crosses `Keys`; on a page a crossing `from: computer`.
2. **The matrix's columns are the setup's**: a page's devices plugged in that it doesn't name are offered over the matrix, and added to it; a column's × takes its device out of the setup, with its routes, crossings, place, mode, load and following, in one edit with one Undo (`setups.patchChanged`). The current setup is what is plugged in, so nothing is added to it or taken out.
3. **A device's profile is kept on its page** (the owner: the whole profile): an optional key `midi` with `drums` (a list of `gm` and `note`, since the library's YAML has no number keys), `bend` (1–96), `mpe` (two channels) and `latency` (0–1000 ms), each passed by where it can't be read; the format stays version 7. It is edited in webmidi's device dialog, opened from a column's head. It is on the page, not in decision 074's state, because a state is ephemeral and a profile is what the person set up.
4. **The latency is the clock's offset**: what this computer sends a device (its clock, the run's ticks) goes that much earlier; the offsets this browser kept before are read until a page keeps one, then let go. A latency is never negative, as webmidi's.
5. **The drum map, the bend range and MPE are kept and edited, read by nothing else yet**: a performance on a device's voices (decision 068) takes them when a score needs them.
6. **The agent reads and sets the patch** (`patch_read`, `patch_set`): on a saved setup a change of its page, undone with `undo_change`; on the current one, the app's own patch.
7. **A clock heard back** (cell-universe#105, item 1): a follower whose driver says it follows a clock and passes it on, plugged in both ways, is sent Start, 96 clocks at 120 BPM and Stop, and passes when 90 come back within 2 s of the last (`CLOCK_CHECK`); asked first where the person's allowance asks, an agent never asking. The Circuit Tracks qualifies by its guide (Clock Tx sends its clock "whatever the source"); the EP-133 doesn't pass one.
8. **Pulses heard on an audio input** (#105 item 2): a Sync out patched to an interface's input is listened to for 4 s from the MIDI tab's clock deck, on every channel it gives, the channel with the most pulses taken; each pulse a rising edge past half the loudest after falling under a quarter, at least 4 ms apart; its tempo from the middle time between pulses at the pulses a quarter the person says (1, 2, 4 or 24; 2 by default, the Circuit Tracks' and the EP-133's), steady when every gap is within a tenth of the middle (`pulsesHeard`). Nothing is sent. Pulses sent stay for their own decision, as #105 bounds.
9. **What plays follows the leading device's tempo** (#105 item 3): a performance started while a device leads moves with it each time its tempo as heard moves by 0.5 BPM or more, from what the lookahead has already sent on (a note or a clock queued keeps its time); a part cells rendered can't be moved without moving its pitch, so a performance with one keeps the tempo it began at.
10. **A sequence on the clock's grid**: the agent's `run_sequence` with `grid` takes each step's `at` and `length` in quarter notes at the leader's tempo, a device heard leading and running or this computer's own run, and starts on its next bar of 4 quarters (the meter isn't heard), found again once the person has answered.
11. **A take armed on the clock**: Record's "On Start" starts a take on the leading device's Start or Continue and stops it on its Stop, while the input is open.
12. **The latency measured**: the device probe takes the middle onset of a device's own notes on the tap it is loudest on, the input's own latency in it, and offers to keep it as the device's `midi.latency`.

## Why

- **One number per fact**: a device's latency was two settings in two places; it is now one, on its page, read by the clock and shown in the matrix.
- **The keys are what a panel row was for here**: playing any device from the computer, routed like an input.
- **No ceremony**: the matrix's add and remove edit the page it already draws; the check sends only what #105 bounds.

## Consequences

- What goes on the wire changes: a note played on the keys, passed on where crossed; Start, 96 clocks and Stop when a clock is heard back, its sequencer running meanwhile; a performance's notes and clocks moved in time as its leader moves, and a sequence's on a bar of its grid.
- A device page may carry `midi`; a setup's `patch` may cross from `computer`; [format.md](../format.md) writes both down.
- Left on cell-universe#143: the runtime offered to webmidi's core once it has held here; on cell-universe#105, pulses sent, which wait for their own decision.
- `node tools/clock/e2e.mjs` holds the keys, the latency kept and taken as the offset, the clock heard back, pulses heard from a file of them, a sequence's notes on its leader's bar and a quarter apart, a take from the leader's Start to its Stop, and what plays twice as fast from what was queued on; `node tools/device-probe/e2e.mjs` the latency measured and kept.
