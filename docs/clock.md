# The clock

MIDI clock and its run (Start, Continue, Stop, Song Position) followed and sent by the app, carried through a setup over MIDI wires and sync jacks, each device's clock settings as parameters.
Decided in [decision 080](decisions/080-the-clock-followed-led-sent-and-kept-on-a-setup.md) (the owner, 2026-12-07: "for midi clock: all as suggested, add clock to setup pages") and [decision 095](decisions/095-this-computer-leads-a-run-and-routes-midi-through-webmidis-matrix.md) (this computer's own run); this page says what is built and what is left.

## Words first

- **"transport"** is decision 007's byte transport in code and MIDI's own word where the MIDI sense is meant (its transport messages: Start, Continue, Stop, Song Position); the app says **the clock** and **its run** for them; the shell's playback bar is `Playback.svelte` (decision 137).
- **"sync"** is the library's syncing here (decision 015) and jambot's syncopation axis in the glossary; the jacks marked Sync carry **clock pulses**, and this page calls them **pulse jacks** and their signal `clock` (`PORT_SIGNALS`).
- **Leader** and **follower**: the one clock a setup runs on and those that take it; kept (decision 137), qualified as "the clock's leader" only where the session contract's follower is in the same place.
- The glossary's rows for "transport" and "clock pulses" are in yggi/music-commons (read at its main on 2026-12-07).

## The pulse jacks, when they are wanted

- **Heard**: a pulse jack patched into an audio input is heard as a clock, its pulses found by onset and its rate the person's or its driver's; the Circuit Tracks' Sync out at 2 a quarter by default.
- **Sent, later**: pulses written into an audio output as a click track is, for a device that takes them on a jack (the EP-133's sync in, a modular); a stereo output's channels are one pulse track and the other's sound, or a channel of a multi-channel interface, which `setSinkId` doesn't reach today; its own decision when wanted.
- **The drivers say their rates** (done): each pulse jack's rates and default, and the setting that changes it, with their sources.

## Not planned

- MIDI Time Code, Ableton Link (UDP, which a browser can't speak; the local stack's bridge could, later), MIDI 2.0's timestamps.
- A device's own tempo set by a message, where a vendor documents one: a parameter of the device's state (decision 074), not the clock.

## Built (decision 080)

- **The words**, and their rows in the hub's glossary.
- **The model**: a grid and a window's ticks (`src/core/midi/grid.ts`), the follower saying where its leader's tick 0 fell (`ClockState.origin`), `clockPaths` with its problems in words (`src/core/setups/clock.ts`), all pure and tested.
- **The drivers' facts**: the Circuit Tracks' and the EP-133's clock switches and pulse rates as parameters with their factory values, the jacks each follows and sends on (`src/core/devices/*/clock.ts`), read in their guides, not yet seen on hardware.
- **The app's clock**: a leader and its followers kept in this browser, offered from the MIDI tab and a setup's page (`src/app/clock.svelte.ts`).
- **Receiving**: a device that leads sets a performance's tempo, and a performance armed on the Performer starts on its Start and stops on its Stop.
- **Sending**: `ClockOut` per follower plugged in while a performance plays, or the clock alone from the MIDI tab; an offset per device; the run judged as a parameter; the agent's `clock_read`, `clock_set` and `clock_run`.
- **A setup's clock**: `clock:` on its page, chosen on its block, its wires lit on the graph and moving while it runs, what stands in its way said.
- `node tools/clock/e2e.mjs` holds it end to end.

## Built (decision 095)

- **This computer's run**: a value in core (`src/core/midi/run.ts`), Start from the top, Stop where its followers stand, Continue there with Song Position, its tempo moved while it runs with no tick doubled, its place set while stopped; the app's one playback; a follower plugged in mid-run picked up on the next sixteenth.
- **The MIDI tab's clock** one deck: who leads, where it is, its tempo typed, nudged or tapped, Start, Continue, Stop and back to the top, the followers and their offsets; a leading device's clock as heard; every clock heard.
- **The setup graph** badges each node's part: it leads at a tempo, follows, or waits for a clock that doesn't reach it, beating while it runs.
- **The agent's `clock_run`** continues from the place, and moves the tempo of a run under way.

## Built (decision 106)

- **A clock heard back**: a follower whose driver passes on the clock it follows is sent Start, 96 clocks and Stop from its line on a setup's clock, and passes when 90 come back within 2 s.
- **The offset is the device's latency**, kept on its page (`midi.latency`), set in the MIDI tab's deck or the matrix's device dialog, or measured by the device probe and kept from it.
- **Pulses heard**: a Sync out patched to an audio input, listened to for 4 s from the MIDI tab's deck, its tempo at the pulses a quarter the person says (`src/core/midi/pulses.ts`).
- **The leader followed**: a performance moves with a leading device's tempo while it plays (`playParts`' `retempo`), a part cells rendered keeping it where it began; the agent's `run_sequence` takes `grid`, its steps in quarters from the leader's next bar; Record's "On Start" takes a take from the leader's Start to its Stop.

## Built (decision 109)

- **The run on the graph**: over a setup's graph, who leads; while this computer leads, where it is, its tempo, Start, Stop and Continue; while a device leads, its clock as heard.
- **The clock a tier of Checks**: where it goes and what stands in its way, the app's clock kept as the setup's, each follower that passes it on heard back, in Verify all.

## Said by hand

A device's clock switches are menus nothing hears: the person says them on its Manage › Settings, and a setup's Use › Settings lists each it needs along its clock's path, unchecked while only the factory's value is assumed ([decision 153](decisions/153-a-devices-state-said-checked-by-hand-and-its-program-changed.md)).

## Left

- **Pulses sent** on an output for a device that takes them on a jack: its own decision, when wanted.
- **A pulse wire checked from a setup**: pulses are heard on an input the person picks; a setup's wires don't yet say which input a pulse jack reaches.
