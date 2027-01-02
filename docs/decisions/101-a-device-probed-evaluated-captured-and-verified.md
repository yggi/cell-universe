# 101 · A device probed, evaluated, captured and verified, from what the computer hears

**Date:** 2026-12-08 · **Status:** §1 accepted and built (the owner, 2026-12-08: "bottom up: we first have to find out 'are we actually listening to the mixer?' on android chrome it's obscured, we could just as well hearing the onboard microphone. also part of the setup check"); §3 accepted (the owner, 2026-12-08, on its pushback: "agreed. go ahead … go for the probe") and built, its profile kept in this browser; §2's and §4's keys proposed to the format, §2's `is:` since replaced by [102](102-a-device-has-roles.md)'s `roles:`, accepted and in the format · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [046](046-the-soundcard-and-audio-ports.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md), [081](081-a-generic-driver-and-a-devices-ports-told-apart.md), [098](098-a-setup-checked-in-three-tiers-each-evaluated-captured-and-verified.md) and [099](099-the-probe-maps-a-setups-routing-through-its-mixer.md)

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

- **Built:** what the person says it is, chosen on the device probe and kept in this browser by device: `instrument`, `effect`, `mixer`, `controller` or `sequencer`.
  - An instrument, a controller or a sequencer is played by its own notes.
  - An effect or a mixer is played through: by a tone from one of this computer's outputs, or by another device's voice.
- **Proposed to the format:** a device page's `is:` key, one of the five, so the library keeps it; replaced by 102's `roles:`, the five now roles a device holds several of, its instrument split in three.
  - `kind:` is the page's own kind (`device`), and `role` is a voice's, so neither can carry it.
- **Its audio:** in and out, by the setup's routes to and from it (048), as now. "2 in from the L6max's SUB OUT, 2 out to CH 5/6" are two routes, not keys on the device.

### 3. The device probe, and what it may send (built)

`src/core/checks/device.ts` plans the steps and reads what was heard; `src/app/device-probe.svelte.ts` runs them; `src/app/DeviceProbe.svelte` is the view (`#/probe`, "Probe…" on a device's page).

1. **Asked who it is:** the Universal Device Inquiry, as Read does now (081), with its reply named.
2. **Where it sounds:**
   - its own note on each channel, 1 to 16 (or its one channel);
   - or, played through, one tone or note.
   - Every track of every input is listened to (099's taps); a track that rises (048's `heard`) hears it.
3. **Through it:** a tone of 440 Hz at −20 dBFS from the output chosen. The level it comes out at against −20 dBFS is its gain, and the first sample 12 dB over the silence before is its latency, as heard from the computer.
4. **Switched:** programs from 1, as many as asked, each with its note or tone. A program changes the sound when its peak moves 3 dB, or its octave bands (63 Hz to 8 kHz) 6 dB on average, against the sound as first heard. A band is its octave's whole power over 43 ms frames, and one 40 dB or more under the loudest of both sounds counts as 40 dB under: read at one frequency over the whole take, the same note counted as changed by where it began and ended (#266). A program heard as nothing is said.
5. **Swept:**
   - Each CC asked for is played at 0 and at 127, with its note or tone. It changes the sound by the same measure, at 0 against 127.
   - The CCs are swept on the first program that sounded, switched back to first, so none is swept on a silent program.
   - Each CC swept is left at 64: its value before isn't known.
6. **Answers:** what it sends while probed, said in a line (027's `heardFrom`): the program changes it echoed, its CCs, its clock.

Its rules (the owner's word, on this pushback):

- **Brick-safe isn't state-safe.** A program change or a CC can't brick a device, but each overwrites what it is playing now, and some devices keep what is changed.
  - So an unknown device's program changes and CCs are taken as `experimental` (073).
  - They are asked about every run, in the probe's dialog: "anything not saved on it is lost; some devices keep what is changed".
  - It doesn't run where Settings never allows the experimental; an agent's allowance never does.
- **Never swept:**
  - 0 and 32 (bank select, sent only with a program change, as MIDI 1.0 pairs them);
  - 6 and 38 (data entry);
  - 98 to 101 (NRPN and RPN), which reach global settings on some devices;
  - 120 to 127 (the channel modes: Local Off, Omni, Mono and Poly), which some devices keep across a restart.
  - A plan that names one is refused.
- **SysEx:** only the inquiry. Decision 004 stands for anything else.
- **The sound:** the dialog asks for master, monitor and phones down. Notes are at velocity 100 and tones at −20 dBFS.
- **Its bounds:**
  - 128 programs and 112 CCs at most;
  - each step 250 ms of note or tone, 400 ms of silence before, 150 ms of ring and 200 ms for latency;
  - stoppable between steps.

### 4. Captured as a profile, verified against it

- **Built: Capture** keeps the last probe's profile in this browser by device:
  - what it said it is;
  - the channels it sounds on and where it is heard;
  - its sound as first heard;
  - its gain and latency through it;
  - the programs and CCs that change it;
  - its answers.
- **Built: Verify** runs a short probe from the profile:
  - its channel;
  - the programs up to the third that changed it;
  - the first three CCs that did.

  It says whether it is the same device (the same reply), heard where it was, on its channel, within 3 dB through it, and its programs and CCs doing what they did.

- **Proposed to the format:** the profile as a page of its own beside the device, so it syncs and outlives the browser.
  - `kind: data`, `format: device-profile@1`, `device:` its link, `probed:` the date;
  - the profile's fields as above in frontmatter, each found by the probe on this unit (the rule that a fact names its source).
  - A driver's delta on `midi@1.0` (077) then reads it: what the probe learned and what a vendor documents meet in one shape.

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

- Built:
  - §1, with `src/core/checks/hearing.test.ts`, and `tools/probe/e2e.mjs` checking it: 14 channels, a device on one channel alone, a one-channel input warned.
  - §2's choice, §3's probe and §4's capture and verify in this browser, with `src/core/checks/device.test.ts` and `tools/device-probe/e2e.mjs`: an unknown synth found on channel 3, its programs and CC 74 found, CC 74 broken and verify warning of it; an unknown pedal played through by a tone, its gain, latency and CC 7 found.
- To check on the owner's gear (cell-universe#60):
  - what Chrome for Android gives when the L6max's input is asked for: its label, its channel count, whether it is the microphone;
  - the device probe on the MS-70CDR, through the L6max's SUB OUT.
- Awaiting the owner's word on the profile page (`format: device-profile@1`); the device page's `roles:` is in the format (102).
- #121's output probe is §3's tone seen from the computer: which output it left by.
