# 063 · An agent plays the devices on the app's clock

**Date:** 2026-12-06 · **Status:** accepted (the owner, 2026-12-06: "yes, go ahead. change on wire accepted. one question up front is fine").

Amended by [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md) (2026-12-07): a sequence's steps are judged by the agent's allowance, not by a driver's cautions alone; a learned control is experimental until the person classifies it, so it is refused by default.

## Context

Decision 057's third step gives the agent the devices: a slot played, a documented CC sent (the EP-133's knob X asked first), a take recorded, and a sequence of these on the app's clock.
The owner's example: sweep knob X in 10 steps, play group A's pad at each, record each take, and put the takes in a crate.
A driver already declares its controls by name from the vendor's documents (decision 027), what of them the device keeps (its cautions, decision 022), and whether it plays a slot on its own speaker (decision 047); Record already keeps a take as a page (decision 031).
An agent's call takes seconds, so it can't time a step; and the bridge failed a call the tab hadn't answered in 30 s.

## Decision

1. **Five tools** (`src/app/contrib/agent-devices.ts`): `device_controls` reads a device's controls as its driver declares them, on the channels set in the app, with which are asked first and why, its slots and its audio input; `device_send` sets a control (cc, 0–127) or plays one (note) for a length; `device_play_slot` plays a sampler's slot on its speaker; `record_take` records a take from a device's input or the default; `run_sequence` runs timed steps of these, its takes put in a crate when asked.
2. **Only what a driver declares goes on the wire**: a control by its driver's name, a cc set or a note played, nothing raw from the agent; a slot by its driver's audition.
3. **The sequence is checked whole before anything is sent** (`planSequence` in `src/core/agent/sequence.ts`, pure): at most 64 steps and 5 minutes, one take at a time from one input, each device, control, value and slot found or the step named that isn't.
4. **Asked once, up front**: every message a driver's caution matches is gathered, and the person is asked once in the app's dialog for the whole sequence, listing them; no, and nothing is sent; a caution the person said never to ask again stays unasked.
5. **The app keeps the time**: each MIDI message goes out with Web MIDI's own timestamp on `performance.now()`'s clock, 150 ms ahead of the first; slots and takes start and stop by timers on the same clock.
6. **A take is a change in the library's history** (decision 062), marked as the agent's, and the crate of a sequence's takes another.
7. **A long call says it is working**: the tab posts `working` to the bridge every 10 s and at each step, which waits on from then and passes it to the client as MCP's progress when the call asked for it, so a sequence or a question the person is still answering outlives the bridge's 30 s.

## Why

- **One question for a sweep**: ten dialogs would make a sweep of knob X unplayable, and the person sees every message it covers before saying yes (the owner, 2026-12-06).
- **Timestamps, not timers, for MIDI**: Web MIDI schedules a message to the millisecond; a timer in a tab drifts with its work.
- **Names from the driver**: the agent learns the controls from `device_controls` and the app keeps decision 004's line, nothing on the wire a vendor doesn't document.
- **Checked whole**: a mistake at step 9 found before step 1 is sent, not after knob X has moved.

## Why not the others

- **Raw MIDI from the agent**: anything on the wire, past every driver's documents and cautions.
- **A call per step**: an agent's call takes seconds, so a sweep's timing would be the agent's latency.
- **A longer wait at the bridge for every call**: a tab gone quiet would be found only minutes later.

## Consequences

- `src/core/agent/sequence.test.ts`: a pad's note on and off at its length, a let-go before the next strike at the same time, a sweep of knob X asked once, a slot and a take planned, overlapping takes and each wrong step said.
- `tools/mcp/bridge.test.ts`: a call the tab says it is working on waits past the bridge's wait, each step a progress notification.
- `node tools/mcp/devices-e2e.mjs` (about 40 s, by hand; 2026-12-06: passes): a fake EP-133 and Chromium's fake microphone; a control set, a pad played 300 ms by its timestamps, an unknown control refused, a sweep of knob X asked once and held until yes, a no sending nothing, a slot played, a take kept, and a 13 s sequence outliving a 12 s wait, its take in a crate as the agent's change.
- Every kind a driver declares, a note on a part and the person's learned controls are decision 064's; the Circuit Tracks' patch parameters (sysex) aren't offered yet.
- What the agent made isn't checked yet: a recording's features, a sweep checked as a cutoff moving, are decision 057's next step.
- A sequence's take is refused while the person is armed or taking a take in Record, and Record is put back on the input the person had open once it ends (2026-12-07); a step that fails is a problem said, never a call left hanging, and the app tells the agent a call still unfinished after 10 minutes.
