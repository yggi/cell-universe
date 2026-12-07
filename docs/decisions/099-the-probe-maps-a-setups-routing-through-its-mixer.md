# 099 · The probe maps a setup's routing, through its mixer where a driver declares one

**Date:** 2026-12-07 · **Status:** proposed · Builds on [098](098-a-setup-checked-in-three-tiers-each-evaluated-captured-and-verified.md), which it starts to build (the owner, 2026-12-07: "build out the overall architecture and include the probe as a general tool in the app, to probe mixer and instrument routing"), and on [048](048-setups.md), [055](055-jack-modes-and-a-mixer-followed.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md) and [097](097-a-soundcheck-plays-a-voice-where-a-setup-hears-it.md)

## Context

Decision 098 designed the checks: three tiers, each evaluated, captured and verified, with the routing probe at the middle.
The owner asked for the architecture and the probe as a tool in the app, usable on any setup: with a mixer the app can set, or with none, by playing instruments and listening.

## Decision

### 1. The checks' shape, in core

- `src/core/checks/tiers.ts`: a tier (`connection`, `routing`, `sound`), a mode (`evaluate`, `capture`, `verify`), and a result: lines in words, each `clear`, `look` or `warn`, the worst of them for the check, or `blocked`.
- `src/core/checks/connection.ts`: the connection tier from what exists, the setup's graph and its wires' checks (048).
  - A device of the setup not online, or a wire that failed, is a warning.
  - A wire not checked yet is said in evaluate, and is to look at in verify.
- `src/core/checks/probe.ts`: the probe, pure: steps out, observations in, a map back.

### 2. A mixer is declared by its driver

- `Driver.mixer` (`src/core/devices/mixer.ts`): a mixer's strips, each with the input jack it hears, its level control and its sends; its sends and the jacks they leave at; the values that mean off, heard and probed; the controls set neutral for a probe; the messages that set values and recall a scene.
- The L6max's (`L6MAX_MIXER_SPEC`), given by its `mixer-set` feature: 8 strips on `input-1` to `input-8`, AUX 1, AUX 2 and SUB MIX, scenes A to D, from decision 055's CC map.
  - The CC curve of a level or a send isn't documented. 100 is taken as about unity and 64 for a send probed with, well under it, until a send's level is measured on the unit (cell-universe#60).
- Nothing else of a mixer is assumed: a driver without one is played and listened to only.

### 3. The probe

What it plays and where it listens:

- **Taps:** every track of every input the computer hears, opened at all its channels; a track is a mixer's strip where its jack is the strip's.
- **Sources:** every device online with a voice (068), one note each, by its driver's trigger, else its first pad, else middle C; at most 12.

Its phases, each from core's steps:

1. **Inputs.** The mixer at every strip heard and every send off; each source played once. A tap that rises (048's `heard`) hears it.
   - A strip two sources share passes one through the other: the one whose driver declares an audio input. Said as shared when that can't be told.
2. **Sends.** Each send raised on one strip a source owns alone, that source played.
   - Another tap that rises is a return.
   - The strip's own tap rising 3 dB over what it held alone is the send coming back to itself, a loop as it stands.
3. **Pre or post.** For each send that returned, its strip's fader at 0 and the send up: a return still heard is pre-fader.

Its bounds: a note of 600 ms, 400 ms of silence before it, 700 ms of ring and 200 ms for latency; a set given 150 ms to land.

### 4. Safety and the feedback guard

- **Asked first.** With a mixer, the probe first asks the person, in a dialog, to turn down the master, the monitor and the phones, and says that the mix as it stands is lost unless saved to a scene.
  - The person chooses what is left after: a scene recalled, or every level and send off.
  - Every message the probe may send to the mixer is then judged once, up front, as every device's is (073).
- **The guard.** While a note rings after a send it raised, every tap is watched every 100 ms (`FeedbackGuard`).
  - A tap is feeding back when it rises 6 dB over its level at the release, stays within 2 dB of it for 800 ms, or reaches −1 dBFS.
  - The send that play raised is then set back to off at once, and the result says so.
  - It lowers only a value the probe set moments before, so its way back is known (decision 004). A send it didn't raise is the person's to pull down, as the dialog says.

### 5. What it finds, and what is kept

- **The map:** each source and the taps it is heard on; each strip's sources and the one they pass through; each send's returns, whether it comes back to itself, and pre or post.
- **The routing check's lines:** the loops; a send raised on a strip it returns to, which would feed back; and a source heard nowhere.
- **Routes proposed** where the setup lacks them:
  - each source into the strip it owns, at its jack;
  - a source into the device it passes through;
  - a source into another interface's track it was heard on;
  - the mixer, at a send's jack, into the device on the strip the send returns on, or on its own strip when it came back to itself. This is the owner's AUX 1 → Circuit Tracks, and AUX 2 → EP-133.
- **Capture:**
  - With a setup page, the proposed routes are written to it as one change with an Undo (`setups.addRoutes`).
  - With none, what is plugged in is saved as a new setup with them: a setup built by the probe.
  - The map is kept in this browser by setup, not on a page: a page of its own is a change to the library's format, still proposed (098 §4).
- **Verify** plays the inputs phase only, and compares each source's taps with the map kept: where it was, moved, or heard nowhere.

### 6. In the app

- **Checks** (`src/app/Checks.svelte`, the view `checks`, "Checks…" on a setup's page): the three tiers, of the setup open or of what is plugged in.
  - Connection: its result, and every wire checked.
  - Routing: the probe, with its mixer offered when one is online, then Capture and Verify.
  - Sound: the Soundcheck (097).
- The runner is `src/app/probe.svelte.ts`.

## Why

- **The mixer declared by its driver**, not by the L6max's view, so the probe is general: another documented mixer joins by its spec, and a setup with none still has its instruments probed.
- **Steps out, observations in** keeps the probe's reasoning pure and tested on the owner's setup as a table, with no hardware.
- **Routes proposed, not written**, until Capture, because a probe can mishear: the person sees each before it lands, and Undo takes it back.
- **The map kept in the browser** until its page's keys are agreed, so no format change rides in on a tool.

## Consequences

- `tools/probe/e2e.mjs` runs it against a fake L6max driven by the CCs sent: a loop, a pre-fader return, a send to nowhere.
- On the owner's L6max, before the probe is trusted (cell-universe#60):
  - whether the USB feed is before the fader (the probe holds either way: it listens with every fader up);
  - a send's level at 64;
  - the guard's timing on a real loop.
- Next, as 098 orders it:
  - the mixer's preset balanced and captured as the setup's `loads`;
  - the map's page, once its keys are agreed;
  - the sound tier's capture and verify (fingerprints, #145);
  - the agent's tool for the probe;
  - the Ready button;
  - the multitrack USB mode checked from the setup's `modes` before probing.
