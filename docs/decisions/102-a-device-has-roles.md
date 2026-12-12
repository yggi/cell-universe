# 102 · A device has roles, found from its driver, said, or probed

**Date:** 2026-12-08 · **Status:** accepted (the owner, 2026-12-08: "roles key accepted, add it to the format") and built: roles found and shown on the device probe, the person's word kept on the device page as `roles:`, in place of 101's `is:` · Builds on [012](012-what-an-item-is.md), [053](053-jacks-bundles-and-modes.md), [068](068-where-notes-are-heard-by-device.md), [080](080-the-clock-followed-led-sent-and-kept-on-a-setup.md), [091](091-a-device-is-a-page-with-parts.md), [097](097-a-soundcheck-plays-a-voice-where-a-setup-hears-it.md), [099](099-the-probe-maps-a-setups-routing-through-its-mixer.md) and [101](101-a-device-probed-evaluated-captured-and-verified.md)

## Context

101 had the person say what an unknown device is, one of five kinds.
The owner, 2026-12-08: "IMHO it is more a case for 'roles'": the NTS-1 is an instrument and an effect; the Circuit Tracks an instrument, an effect, a mixer and a sampler; the EP-133 an instrument, an effect and a sampler; the L6max a mixer, an effect, an interface and a recorder; all of them control; the NTS-1, the Tracks and the EP-133 also sequencers.
Then, on the word and the list: "I think the name is ok. each is its own role in its specific context. an voices role in a score or cell, a clocks role in a setup, the roles of a device"; and "we could drop 'instrument' from the list for 'synthesizer' and 'sampler'", with `acoustic` for what makes sound in the air and `visual` for MIDI-controlled lights and lit pads.
A device does several things at once, and each thing it does decides what it can do, what is on it, what is for it, how it is probed, how it is checked and how it sits in a setup.

## Decision

### 1. Ten roles, several to a device

In the owner's words (`ROLES`, `ROLE_WORDS` in `src/core/devices/roles.ts`):

- **synthesizer:** an instrument, making audio from events by its engines.
- **sampler:** an instrument, making audio from events by recordings it holds.
- **acoustic:** an instrument, making sound in the air from events, heard only by a microphone.
- **sequencer:** holds events of its own and plays them on its own, following a clock and its run (080's words; "transport" waits for the hub's glossary).
- **effect:** audio in, audio out, the in changed on its way out.
- **mixer:** several audio inputs to several outputs, its routing controlled.
- **interface:** audio into data for a computer, and back.
- **recorder:** records audio onboard.
- **control:** sends events that play or set other devices.
- **visual:** makes light from events: lamps, or pads lit in colours (a Launchpad is a control and a visual).

Instrument is not a role but the three that make sound from events (`INSTRUMENTS`, `isInstrument`): what plays them, probes them and soundchecks them asks for the group, and the role says how its sound is made.
They are 012's item kinds one level up: an instrument turns events into sound, an effect (012's processor) audio into audio, a sequencer holds events.

### 2. Each role held with its evidence

A role is held from one of three sources, each with why (`HeldRole`, `rolesOf`):

- **driver:** a fact a driver already declares, read by `driverRoles`:
  - synthesizer: a voice that is not passed (068), unless the device holds samples and hosts no engine (007), whose voices then play its samples;
  - sampler: samples;
  - acoustic and visual: no driver fact yet, the person's word alone;
  - sequencer: a clock it follows (`clock.takes`, 080);
  - mixer: `Driver.mixer` (099), or more than one audio jack in passing to more than one out (053's `through`);
  - effect: one audio jack in passing to an out;
  - interface: tracks it records to a computer, or audio it plays from one, over USB audio;
  - control: a MIDI out.
- **said:** the person's word, for a device with no driver or a role its driver does not show.
- **probed:** what the device probe found (101): an effect if a tone was heard through it, a control if it sent anything; a channel that sounded says an instrument, never which, since a synthesizer, a sampler and an acoustic sound alike to it.

A role its driver shows cannot be unsaid; one the person said shows as theirs, so a driver fact found missing is visible.

### 3. What a role means across the app

| Role        | Can do (Do, 091)                   | On it                    | For it                      | Probed by                                    | Checked by                                                             | In a setup                                     |
| ----------- | ---------------------------------- | ------------------------ | --------------------------- | -------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------- |
| synthesizer | play, its patch's parameters       | patches, its slots       | instrument pages, scores    | its notes, channel by channel (101)          | the soundcheck (097)                                                   | an events in, an audio out                     |
| sampler     | load, record a sample              | samples in slots         | recordings, kits            | its notes, a slot played                     | the soundcheck, its slots' fingerprints                                | as an instrument                               |
| acoustic    | play                               | —                        | scores                      | its notes, through a microphone              | the soundcheck, through a microphone; the hearing check wants one here | an events in, a microphone near it             |
| sequencer   | start and stop a run, its patterns | projects, patterns       | scores, cells pieces        | a clock started and stopped, its notes heard | the clock's check (080)                                                | a clock badge, as clock roles now              |
| effect      | its program, its CCs               | its programs             | processor pages             | played through (101)                         | gain and latency through it                                            | an audio in and out; a route into it needs one |
| mixer       | scenes, levels, sends              | its scenes, its projects | mixer presets               | the routing probe (099)                      | routing's tier (098)                                                   | strips, sends, the routes through it           |
| interface   | record, play                       | —                        | —                           | the hearing check (101 §1), #121             | which input this computer hears                                        | the computer's edge                            |
| recorder    | arm, record                        | its recordings           | —                           | its recordings listed                        | —                                                                      | an audio in                                    |
| control     | learn its controls                 | its templates            | mappings                    | its sends watched (027)                      | its MIDI out heard                                                     | an events out                                  |
| visual      | light it                           | its colours, its scenes  | light patterns, pad colours | the person watching; a camera, later         | the person watching                                                    | an events in, no audio                         |

None of these uses is built yet but the probe's; each is a place a role, once on a device page, can stand in for a list of drivers.

### 4. The owner's gear against its drivers

`src/core/devices/roles.test.ts` holds the owner's list against `driverRoles`:

- **Circuit Tracks:** a synthesizer by its engine and a sampler by its samples; mixer missing; its internal mix is not declared (its tracks to its outs).
- **EP-133:** a sampler, its voices its samples; effect missing (its input through its effects is not declared); interface more than the owner said (its driver declares USB audio, OS 2.5).
- **L6max:** effect and recorder missing; its EFX is no jack's passage, and recording to its card is a capability no driver fact holds.
- **NTS-1 mk2:** nothing missing: its jacks (cell-universe#206) and its clock are declared.

Each is a driver fact to add, from a manual, filed as its own issue; until then, the person says it.
All four are declared since [142](142-a-devices-mix-effects-and-recorder-are-driver-facts.md) (#221): the Circuit Tracks' `mix`, the EP-133's and the L6max's `effects`, the L6max's `recorder`.

### 5. The word

"role" already names a voice's (pitched, drums, passed), a clock's (leads, follows, waits), a multitrack's and a cells part's; each is a role in its own context, a voice's in a score or a cell, a clock's in a setup, a device's on its page (the owner, 2026-12-08), so the word stays.
"capabilities" was weighed and is taken (007, 013: what a driver speaks to a device through, each with its tier), as is "features" (033: what a recording is measured for); "traits" says what a thing is, not what it does in a setup.
A setup uses some of a device's roles: the L6max can be an effect, and in the owner's setup it is the mixer and the interface.

### 6. In the format

A device page's `roles:` key, a list of the ten, holding what the person said; what a driver shows is never written ([format.md](../format.md)).
It is an optional key a reader of version 7 before it passes by, as `firmware:` and `controls:` were, so it adds no version; a reader passes by a role it doesn't know, so a later version's roles don't stop a page reading.
The words are the format's (`DEVICE_ROLES` in `src/core/format/library.ts`), and `src/core/devices/roles.ts` reads them from there.
It replaces 101's proposed `is:`, which held one of five; 101's controller is control, its instrument one of the three, and its kinds are roles.

## Consequences

- Built: `src/core/devices/roles.ts` and its test; the device probe's plan and profile name a role (`as`) and the roles found (`roles`), its lines saying "Found to be an instrument and a control." and asking the person to watch a visual; the probe view showing each role held, why, and the person's word as checkboxes, written to the device page's `roles:` with an Undo; `tools/device-probe/e2e.mjs` checking both and the pedal's page holding `roles: [effect]`.
- Not built: §3's table beyond the probe; the badges in the setup graph. §4's driver facts built by [142](142-a-devices-mix-effects-and-recorder-are-driver-facts.md).
- Not built yet: the roles shown on a device's own page (091), beyond the probe.
