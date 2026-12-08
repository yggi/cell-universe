# 101 · A device probed, evaluated, captured and verified, from what the computer hears

**Date:** 2026-12-08 · **Status:** §1 accepted and built (the owner, 2026-12-08: "bottom up: we first have to find out 'are we actually listening to the mixer?' on android chrome it's obscured, we could just as well hearing the onboard microphone. also part of the setup check"); §3's allowance accepted (the owner, 2026-12-08, on the pushback: "agreed. go ahead … go for the probe"), its probe being built; §2's `kind` and §4's profile page proposals to the format · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [046](046-the-soundcard-and-audio-ports.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md), [081](081-a-generic-driver-and-a-devices-ports-told-apart.md), [098](098-a-setup-checked-in-three-tiers-each-evaluated-captured-and-verified.md) and [099](099-the-probe-maps-a-setups-routing-through-its-mixer.md)

## Context

The owner, after 099: "we pull this approach through the whole device stack with the template device".
An unknown device is added on the generic driver (081), and the person says what it is and how it is wired: an effect, its stereo input from the L6max's SUB OUT, its stereo output into the L6max's CH 5/6.
The app then probes it: MIDI and test tones sent to it, audio routed through it, programs switched and CCs sent to find which have an effect, its answers watched, its controls learned.
That is 098's three modes one level down: evaluate is the probe, capture is a device profile, verify is the same device behaving the same way.
The vision: the L6max attached as a black box and figured out by probing alone.

The owner on the risk: "all devices should be brick-safe from 'normal' midi messages, so probing an unknown device this way is acceptable risk, with a warning to turn down master level and headphones for the sounds".

And first, bottom up: every probe trusts that the input it opened is the interface it was taken for.
Chrome for Android hides which input it gives (046), and the tablet's microphone is always there.

## Decision

### 1. What this computer hears, checked first (built)

Part of the connection tier (`src/core/checks/hearing.ts`, "What this computer hears" on Checks):

- **Opened:** each input is opened at all its channels and listened to in silence for 400 ms. Its label, its channel count and its floor are said.
- **Its channels:** a count its driver doesn't name tracks at is a warning: "probably not it, but a microphone or the system's default input". The L6max's USB audio gives 14 (`recordTracks`), and a tablet's microphone gives 1 or 2.
- **Its silence:** every channel holding one signal, each sample within a thousandth of the first's peak, is to look at: a microphone, or one input on every channel.
- **The proof, from a probe (099):** a device played and heard on one channel of an input alone is heard on a line, since a microphone hears a sound on all its channels at once. It is clear only then.
  - A device heard on every channel alike is a warning: a microphone in the room.
  - With master and monitor down, as the probe's dialog asks, a microphone hears nothing at all, and that is said too.
- "Listen" plays nothing; the probe runs the same check on the inputs it opens, and adds the proof.

### 2. A device described, before it is known

Proposed: a device page on the generic driver says what the person knows.

- Its **kind**: `instrument`, `effect`, `mixer`, `controller`, `sequencer`. This is a new key on the device page, a change to the format, proposed here.
- Its **audio**: channels in and out, each by a jack of its own (`audio-in`, `audio-out`), so a setup's routes can name them. "2 in from the L6max's SUB OUT, 2 out to CH 5/6" are then two routes on the setup (048), not keys on the device.
- Its **ports**, as now (081).

### 3. The device probe, and what it may send

Proposed: the same steps-out, observations-in shape as 099, on one device.

1. **Asked who it is:** the Universal Device Inquiry, as Read does now (081).
2. **Played:** a note on each channel, listened for where its routes say it is heard (099's taps); where it sounds, its range and velocity found, a few notes at a time.
3. **Passed through:** for an `effect`, a test tone (a sine and a sweep, at most −20 dBFS) played from the computer's output into its input, where the setup routes one. Its output is measured: gain, latency, what it does to the spectrum, and whether it passes at all.
4. **Switched:** program changes 0 to 127, each with a note or the tone, the sound measured against the one before. A program is found where the sound changes.
5. **Swept:** each CC, one at a time, from its middle to an end and back, with a note or the tone. A CC is found where the sound changes. Its answers on the device's MIDI out are learned as its controls (027).
6. **Answers:** what it sends while probed (CCs echoed, a program change sent back, its clock) is kept as what it does.

What I push back on, before any of it is built:

- **Brick-safe isn't state-safe.** A program change or a CC can't brick a device, but each overwrites what it is playing now.
  - An unsaved patch edit is lost, and some devices keep what is changed: some save as they go, some write a CC to their globals.
  - So an unknown device's program change and CC are not `parameter` but `experimental` (073), asked every time, with the warning: "anything not saved on it is lost; some devices keep what is changed".
- **Some CCs are modes, not sounds.**
  - Never swept: 120 to 127, the channel-mode messages (Local Off, Omni, Mono and Poly), which some devices keep across a restart.
  - Never swept: 98 to 101, 6 and 38 (NRPN, RPN and data entry), which reach global settings on some devices.
  - Bank select (0, 32) only with a program change, as MIDI 1.0 pairs them.
- **SysEx: only the inquiry**, never anything a vendor didn't document; 004 stands for SysEx.
- **The sound:** the probe's dialog (099) asks for master, monitor and phones down; notes are at velocity 100 at most, test tones at −20 dBFS at most.
- **Its bounds:** at most 128 programs and 119 CCs, 300 ms each with its note or tone; about 2 minutes for a whole sweep, which can be stopped at any point.
- **Its way back:** the program it was on, where it answered with one, is sent back after; else the person is told which program to choose.

### 4. Captured as a profile, verified against it

Proposed:

- **Capture:** what the probe found is written as the device's driver grows (077), as a delta on `midi@1.0`. Each fact says it was found by the probe on this unit, with a date (the rule that a fact names its source).
  - The kind, the channels and voices played, the programs found, the CCs learned and their answers, and the pass-through's gain and latency.
  - Kept on the device's page or a page of its own beside it. Either is a change to the format, proposed to the owner before any page is written.
- **Verify:** a short probe: the inquiry, a note, the tone through, three programs and three CCs found. It says whether this is the same device behaving the same way.

### 5. The black box, the vision

The L6max probed as an unknown device would find:

- its 14 USB channels (§1);
- the inputs heard on each (099's inputs);
- which CC moves which channel's level, or a send's return (§3's sweep, heard on its own USB channels);
- its scenes (programs).

That is most of what its driver now reads from documents. It is not a goal now, but every step above builds toward it, and a documented driver is then checked against what its unit does.

## Why

- **The input first**, because every probe up the stack trusts it. On Android the app can't see which input it was given, and a probe that hears the microphone would map the room.
- **One channel alone as the proof**, because it is a property of a line that no microphone has, with nothing to send.
- **Experimental, not parameter**, because the owner's "brick-safe" holds for the hardware, not for the person's work on it. An unknown device's CCs are unknown, and 073 has the class for that.
- **A profile as a driver's delta**, so learned facts and read facts share one shape. A probe-learned driver later meets the vendor's document in one place.

## Consequences

- Built now: §1, its tests (`src/core/checks/hearing.test.ts`) and `tools/probe/e2e.mjs`'s check of it (14 channels, a device on one channel alone, a one-channel input warned).
- To check on the owner's tablet (cell-universe#60): what Chrome for Android gives when the L6max's input is asked for. Its label, its channel count, and whether it is the microphone.
- Awaiting the owner's word on §3's allowance (`experimental`, the CCs left out, the warning). Then §2's `kind` and §4's profile page as proposals to the format, then the probe's steps in core against a fake effect (a 14-channel fake with a pedal whose CCs change its gain).
- #121's output probe is §3's step 3 seen from the computer: which output the tone left by. It shares the test tone.
