# 098 · A setup checked in three tiers, each evaluated, captured and verified

**Date:** 2026-12-07 · **Status:** proposed, a design; nothing of it built beyond what it names (the owner, 2026-12-07: "checks as a tiered system in setups: connection check - routing check - sound check. each check has three modes: evaluate (see what's going on), capture (create a fingerprint / map of the current state), verify (compare the capture against the current state) … before a gig, one button checks and gets everything ready in these stages") · Builds on [048](048-setups.md), [053](053-jacks-bundles-and-modes.md), [056](056-a-mixer-set-presets-and-scenes.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md), [080](080-the-clock-followed-led-sent-and-kept-on-a-setup.md), [084](084-a-hull-a-mix-and-names-suggested.md) and [097](097-a-soundcheck-plays-a-voice-where-a-setup-hears-it.md)

## Context

Decision 097 built the top of this from the end: a voice played where a declared route says it is heard.
The owner's setup has the devices wired into each other through the L6max, not just into it:

- the Circuit Tracks and the EP-133 into mixer channels;
- AUX 1 to the Circuit Tracks' input 1, and the NTS-1 into its input 2, so the NTS-1 is heard through the Circuit Tracks;
- AUX 2 to the EP-133;
- SUB OUT to an MS-70CDR, and the MS-70CDR back into a mixer channel.

A route declared by hand in such a setup is easy to get wrong, and a send whose return comes back on a channel that sends to it again is a feedback loop.
The mixer can be told much over MIDI and heard on every channel over USB, so the computer can probe the whole setup and find the routes itself.

What the L6max allows, and doesn't ([devices.md](../devices.md), decisions 054 to 056):

- **Over MIDI:** each channel's level, pan, mute, EQ, and its AUX 1, AUX 2, SUB MIX and EFX sends; scenes A to D recalled. All of these were read from midi.guide's map, and the level, pan and mute were also seen on the owner's unit.
- **Not over MIDI:** the master fader, the AUX and SUB masters, the monitor and phones, each channel's GAIN, and each send's pre or post switch.
- **Not readable:** the mixer's state. It is known only once heard or sent.
- **Heard over USB:** in multitrack mode, each channel (Input 1 to 4 mono, Input 5 to 8 stereo) and the master. The AUX, SUB and monitor outputs are heard only where they come back on a channel.
- **Unknown:** whether a channel's USB feed is taken before or after its fader and EQ. It is in no manual read; it is checked on hardware (cell-universe#60).

## Decision

### 1. Three tiers, each in three modes

|                | Evaluate: what is going on                                                                   | Capture: kept as what should be                                                                                                             | Verify: what is, against what was kept                             |
| -------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Connection** | the devices online and their USB wires, probed (048); cables found by routing's probe        | the setup page's `devices` and `routes` (048, exists)                                                                                       | every device and wire of the page present and checked: one verdict |
| **Routing**    | the audio paths probed through the mixer (§2): inputs, sends and returns, loops, pre or post | the routes written to the setup page; the mixer's preset, balanced, as its `loads` (056, 074); the map of what was heard, a page of its own | a short probe against the map                                      |
| **Sound**      | each voice played where it is heard (097); the devices against the clock                     | each note's fingerprint, a page of its own; each device's clock offset (080)                                                                | a run against the fingerprints, within their spread                |

- A tier's verify comes before the next tier's evaluate: routing is probed only through connections that work, sound only on routes that work.
- Every mode is the person's to start; the agent reaches each by a tool of its own, with the same bounds.
- A result is the session's, kept by the setup, never written to the page except by a capture (as 048's wire states).

### 2. Routing evaluated: the setup probed through the mixer

The routing probe uses a mixer whose driver declares what it can be told over MIDI and where each of its channels is heard over USB.
The L6max is the first: a new `Driver.mixer` with its strips, their controls and sends, and the USB track that hears each channel.

0. **Safe first.** The probe listens only on USB, but whatever it sends to the mixer also reaches its master, monitor and phones.
   - The person turns down the master, the monitor and the phones, or the speakers, and says so. No MIDI reaches them.
   - It runs only in the L6max's multitrack USB mode, which the setup's `modes` say (055).
1. **A known state.** The probe's preset is sent to the mixer: every level, send and EFX at 0, EQ flat, nothing muted.
   - The mixer's state can't be read, so whatever the person had set is lost (decision 004's way back).
   - The person is first asked to save it to a scene on the unit, or to go on without it. The probe's later Undo recalls that scene.
   - From here every value is known, sent by the app.
2. **Inputs.** Each device that can be played (a voice, 068; a documented trigger, 048) is played once, and every channel's tap is watched.
   - The channel that rises is the device's input. If the USB feed proves post-fader, each channel's level is raised in turn instead.
   - A device heard on another device's channel plays through it (the NTS-1 on the Circuit Tracks' channel).
   - A channel that rises for two devices is a device both pass through.
3. **Sends and returns.** One send at a time (AUX 1, AUX 2, SUB MIX) on one channel with a known source, raised to −20 dB, the source played.
   - Any other channel that rises is a return of that send: AUX 1 → the Circuit Tracks → its channel.
   - A device that only passes audio (the MS-70CDR, or anything with no voice) is found here, by where its send comes back.
4. **Loops.** A send whose return comes back on a channel that has the same send is a loop: AUX 1 → the Circuit Tracks → channel 1 → AUX 1.
   - Found from step 3's map before anything is raised there.
   - Said in words with the channels and devices it passes; the probe never raises that send on that return channel.
5. **Pre or post.** With a channel's level at 0 and its send up, a return heard means the send is pre-fader; else it is post. Said per channel and send, since the L6max switches it per channel on the unit, not over MIDI.
6. **Levels.** Each source's loudness at its channel (097's measures); each channel's level proposed so the sources stand as the person wants them (equal by default); the GAIN knob said in words where a level can't reach (097's gain advice).

Bounds, each a number to keep the probe short:

- at most 8 channels and 3 sends;
- one note of 600 ms per check, and a send at most −20 dB;
- the whole probe at most 3 minutes;
- every message it sends asked once, up front, as a sequence is (063).

### 3. Feedback, watched and suppressed

- **Structural:** a loop found in §2 is kept in the map. Any preset or Set on the mixer page that would raise that send on that channel is warned of first.
- **Dynamic, while probing:** a return channel rising more than 6 dB in 500 ms with nothing played is feedback, and the send just raised is set back to 0 at once.
  - This guard is the one write the app makes on its own. It only lowers a value the app itself set moments before, so its way back is known.
  - It is proposed for the owner to accept, because nothing else here writes unasked.
- **Dynamic, in a gig:** the same guard, armed by the person, on the loops the map knows. Later, once the probe's version is seen working on hardware.

### 4. Captures are pages

- **Connection:** the setup page, as now.
- **Routing:**
  - the routes the probe found, written to the setup page as the person's routes would be (048), one change with an Undo;
  - the balanced mixer preset, a processor page of `engine: livetrak-l6max` (056) named in the setup's `loads` (074);
  - the map of what was heard (inputs, sends and returns, through, loops, pre or post), a page of its own beside the setup.
- **Sound:** the fingerprints, a page of their own (the owner, on 097).
- The map's and the fingerprints' keys are a change to the library's format, proposed to the owner before any page is written.
  - Their likely shape: `kind: data`, a `format` naming the check and its version, `setup` its link, and the measures in frontmatter.

### 5. One button before a gig

Ready runs the stages in order and stops at the first that fails, saying where and what to do:

1. connection verify;
2. the mixer's preset loaded;
3. routing verify;
4. the setup's `loads` (programs, presets, CCs; 074);
5. the clock (080);
6. sound verify.

Everything it sends is asked once, up front; its Undo walks back what was loaded.

### 6. The map meets the recordings

A LiveTrak project folder (084) imported with its setup's routing map:

- each track named by the device heard on that channel;
- the mix starting from the captured preset's levels and pans;
- an overdub (#138) aligned by the latency the probe measured.

## Why

- **Three modes in every tier** make every check one shape: see it, keep it, compare to it. Building a setup becomes evaluate then capture, and getting ready becomes verify.
- **Probing through the mixer** because it is the one device that hears every channel apart and can be told every send. The routes the person would declare by hand are found instead, including the ones that loop.
- **A known state first** because the L6max can't be read. Without it, "raised the send and heard nothing" can't be told from "the fader was already down".
- **Loops kept in the map** so a preset that would close one is warned of before it is sent. A loop found only by ear is found at full volume.
- **The guard only lowers what it raised** so the one unasked write has its way back by construction.

## Consequences

- Before any of it is built, three things are checked on the owner's L6max (cell-universe#60):
  - whether its USB channels are pre- or post-fader;
  - whether a send is heard on USB anywhere but through a return;
  - how long a note takes to come back through AUX 1 and the Circuit Tracks.
- A fake mixer for the e2e: a 14-channel fake input whose channels are a small audio graph of the setup (sends, returns, a loop), driven by the CCs sent. The probe is built against it.
- #145's steps become this decision's sound tier: fingerprints there, the gain plan in §2's levels.
- Order of work: the checks' shape and the connection tier (on what exists) → `Driver.mixer` and the fake → routing evaluate → routing capture and verify → sound capture and verify → Ready → recordings.
