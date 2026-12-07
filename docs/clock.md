# The clock

A plan, not yet a decision: MIDI clock and its run messages (Start, Continue, Stop, Song Position) sent and received by the app, carried through a setup over MIDI wires and sync jacks, with each device's clock settings as parameters.
The owner, 2026-12-07: "plan out midi clock and transport as a bigger feature. sending, receiving, flow in setups, relation to sync port, ...".
Whose: the owner's, for the questions at the end; then an agent's, phase by phase.

## Words first

- **"transport"** is decision 007's here (bytes in and out, webmidi's SysEx transport) and the shell's playback bar (`Transport.svelte`, decision 067); the hub's glossary has no row for MIDI's sense of it.
  Until a row is written there (the charter's rule 11), this project says **the clock** and **its run** (Start, Continue, Stop, Song Position), never "transport" in MIDI's sense.
- **"sync"** is the library's syncing here (decision 015) and jambot's syncopation axis in the glossary; the jacks marked Sync carry **clock pulses**, and this page calls them **pulse jacks** and their signal `clock` (`PORT_SIGNALS`).
- **Leader** and **follower**: the one clock a setup runs on and those that take it; neither word is in the glossary, and none collides.
- Step 0 of the work is a glossary row for each of "transport" (MIDI's run) and "clock pulses", proposed to yggi/music-commons; it is outward-facing, so it waits for the owner.

## What is here already

- **Followed** (decision 075, cell-universe#85): `src/core/midi/clock.ts` reads each input's tempo from 24 clocks a quarter, its run and its place in sixteenths; the MIDI tab shows them; nothing is sent.
- **webmidi v0.18.0 sends a clock** (`@yggi/webmidi/core` `ClockOut`, lifted from Cell studio and Jambot): a window's ticks timestamped on the audio clock through `clockOffset`, Start 2 ms before tick 0, Song Position and Continue on a 16th elsewhere, Stop just after the last tick sent, a moved grid never doubling a tick.
- **cells makes ticks** (`ticksBetween` and `ClockTicks` in cells' midi module, v0.35.1): the ticks of a cells plan between two times, the shape `ClockOut.play` takes.
- **The app's time**: one playback (decision 067) schedules notes ahead on the audio clock, MIDI by Web MIDI timestamps against `performance.now()` read once at start (`src/app/player.ts`); a performance (decision 069) has a tempo as a ratio of its score's; a sequence (decision 063) runs on the same clocks.
- **Jacks** (decision 053): MIDI streams on USB and DIN carry the clock inside them; pulse jacks are `clock` streams: the Circuit Tracks' Sync out ("a clock signal of 5 V amplitude … two pulses per quarter note" by default [read in docs: User Guide]), the EP-133's sync in and out [read in docs: TE's guide, 1.2]; the L6 and L6max send no clock [read in docs].
- **Setups** (decisions 048, 051, 054): a route may be `signal: clock`, drawn and kept; nothing checks it, and nothing knows which device leads.
- **A device's state** (decision 074): a flow parameter is where a device's clock setting belongs (clock in on or off, pulses per quarter out), a menu where only the device sets it.

## The model (pure, `src/core/clock/`)

1. **A grid**: a tempo in quarter notes a minute, 24 ticks a quarter, a place in ticks, running or not; Song Position is the place in 16ths (6 ticks), at most 16383.
2. **Ticks of a window** at a steady tempo, in `ClockTicks`' shape, so `ClockOut` sends them as it sends cells' (a cells piece playing hands its own `ticksBetween`, its tempo the language's).
3. **A follower that locks**: the follower of decision 075 grows a phase estimate, each heard tick's time against the grid's, smoothed (a first-order loop, its gain chosen and named in a test), so the app can place a note on a device's beat, not only say its tempo; a clock gone for 1 s is let go, as now.
4. **Pulses**: a pulse jack's rate in pulses a quarter (1, 2, 4, 24 or 48), so a grid becomes pulses and pulses a grid; a follower's rate unknown says so rather than guessing.
5. **The clock through a setup** (`clockPaths`, beside `signalPaths` in `src/core/setups/paths.ts`): from the leader, every wire the clock can take, a MIDI wire where its sender sends clock out and its receiver takes clock in, a pulse wire where the rates agree, a Thru passing it on; each device's state read for those settings (decision 074), unknown where nothing knows.
   What it finds wrong, in words: two leaders reaching one device; a loop (a clock back into its leader through a Thru); a device the setup says follows with no way from the leader; a device set to its own clock; pulse rates that disagree; a setting nobody knows, to be said by the person.

## Receiving

- **One leader chosen**: the app's own clock, or one device heard sending clock (the MIDI tab and a setup's page offer each input heard); the choice kept in this browser, a setup's choice once the format has it (below).
- **The app follows**: its tempo the leader's, smoothed; a performance, a score or a sequence started on the leader's Start, at its next bar unless the person says beat; stopped on its Stop; Continue picks up at Song Position.
- **Record on the leader's run**: a take armed to start on Start and stop on Stop, its tempo and place kept on the take's page as facts (a format question, below).
- Nothing new goes on the wire: only listening, so no impact to judge.

## Sending

- **To the outputs a setup or the person names**, through `ClockOut`, one per output, its ticks the app's grid's (or a cells piece's own), stamped through webmidi's `clockOffset` so a device hears its clock with the notes the app plays it.
- **The run follows what plays in musical time**: a performance, a score, a sequence or a cells piece sends Start (or Song Position and Continue) and Stop; a recording played or a slot auditioned sends nothing.
- **A device a beat late**: an offset per output in milliseconds, measured by webmidi's link probe or by the setups' audio check (a note played and heard back, decision 048), or said by the person; kept in this browser, since it is this machine's.
- **Its impact** (decision 073): the clock and Song Position set a parameter (the follower's tempo and place); Start and Continue toggle (a device's sequencer runs until Stop); Stop is always sent, as a note off is; so both actors' default allowances send it, and a person who lowers theirs is asked.
- **Never two leaders**: an output whose device is heard sending its own clock isn't sent one without the person's word; a tab hidden or an output gone sends Stop first where it can.
- **The agent**: `clock_read` (the grid, the leader, each input heard), `clock_set` (a tempo, a leader), `clock_run` (start and stop), each judged by its allowance; a sequence's steps on the grid, so an agent's sweep lands on beats.
- What goes on the wire changes here: this phase needs its decision and the owner's yes before it is built (AGENTS.md: stop, push back, recommend).

## A setup's clock

- **Its leader and its followers drawn**: the graph's MIDI and pulse wires that carry the clock lit as the clock runs, a pulse wire showing its rate, the leader marked.
- **Checked**: a MIDI clock wire by sending the follower a clock and hearing it back where its clock out follows its clock in, else by the person's word; a pulse wire by listening on an audio input it is patched into (pulses found by onset, their rate measured) or by the person's word; a failure narrowed in words as the setups' checks are.
- **Against the state**: a device's clock setting known otherwise than the setup expects is said, as a jack's mode is (`modeMismatches`, decision 074).
- **Kept on the page**: `clock: { leader, sends }`, the leader a device or the computer, the outputs it sends to; a change to the library's format, so it waits for the owner (format.md, decision 048).

## The pulse jacks

- **Followed**: a pulse jack patched into an audio input is heard as a clock, its pulses found by onset and its rate the person's or its driver's; the Circuit Tracks' Sync out at 2 a quarter by default.
- **Sent, later**: pulses written into an audio output as a click track is, for a device that takes them on a jack (the EP-133's sync in, a modular); a stereo output's channels are one pulse track and the other's sound, or a channel of a multi-channel interface, which `setSinkId` doesn't reach today; its own decision when wanted.
- **The drivers say their rates**: each pulse jack's rates and default, and the setting that changes it, with their sources; the Circuit Tracks' and the EP-133's read from their guides before they are declared, never guessed.

## Not planned

- MIDI Time Code, Ableton Link (UDP, which a browser can't speak; the local stack's bridge could, later), MIDI 2.0's timestamps.
- A device's own tempo set by a message, where a vendor documents one: a parameter of the device's state (decision 074), not the clock.

## Phases

1. **Words**: the glossary rows proposed to the hub (the owner's to send).
2. **The model**: the grid, a window's ticks, the locking follower, pulses and `clockPaths`, all pure, with tests; nothing on the wire.
3. **The drivers' facts**: clock out and in per MIDI jack, pulse rates, the clock settings as flow parameters (decision 074), each with its source and whether it was run on hardware.
4. **The app's clock**: one grid in the app that playback, performances and sequences run on; its tempo and run in the shell's bar and the MIDI tab; tap tempo; nothing sent.
5. **Receiving**: a device as leader, followed and locked; performing and recording on its run; an e2e with a fake device sending a clock.
6. **Sending**: its decision first; `ClockOut` per output, offsets, impacts, never two leaders, the agent's tools; an e2e that hears the ticks a fake device receives and their spacing.
7. **A setup's clock**: drawn, checked, against the state; the page's `clock:` once the format's change is agreed.
8. **Pulses**: heard on an audio input; sent on an output when a device needs it.

## For the owner

- **The words**: "the clock" and "its run" here, and glossary rows for "transport" and "clock pulses" proposed to the hub? (recommended)
- **Who leads by default**: nobody until chosen (recommended: nothing sent unasked, and a device heard sending clock offered as leader), or the app always?
- **What sends Start**: only what plays in musical time (recommended), or every Play?
- **Where a tempo lives**: a score's own, moved by its performance's ratio (as now), with the leader's tempo overriding while followed (recommended); or one tempo on the setup?
- **The setup's `clock:` key**: agree to the format change in phase 7, or keep the leader in this browser only?
- **Pulses sent from an audio output**: wanted, and for which devices?
