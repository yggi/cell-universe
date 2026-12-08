# 102 · A device has roles, found from its driver, said, or probed

**Date:** 2026-12-08 · **Status:** proposed; roles found and shown on the device probe, the person's word kept in this browser; the device page's `roles:` key proposed to the format, in place of 101's `is:` · Builds on [012](012-what-an-item-is.md), [053](053-jacks-bundles-and-modes.md), [068](068-where-notes-are-heard-by-device.md), [080](080-the-clock-followed-led-sent-and-kept-on-a-setup.md), [091](091-a-device-is-a-page-with-parts.md), [097](097-a-soundcheck-plays-a-voice-where-a-setup-hears-it.md), [099](099-the-probe-maps-a-setups-routing-through-its-mixer.md) and [101](101-a-device-probed-evaluated-captured-and-verified.md)

## Context

101 had the person say what an unknown device is, one of five kinds.
The owner, 2026-12-08: "IMHO it is more a case for 'roles'": the NTS-1 is an instrument and an effect; the Circuit Tracks an instrument, an effect, a mixer and a sampler; the EP-133 an instrument, an effect and a sampler; the L6max a mixer, an effect, an interface and a recorder; all of them control; the NTS-1, the Tracks and the EP-133 also sequencers.
A device does several things at once, and each thing it does decides what it can do, what is on it, what is for it, how it is probed, how it is checked and how it sits in a setup.

## Decision

### 1. Eight roles, several to a device

In the owner's words (`ROLES`, `ROLE_WORDS` in `src/core/devices/roles.ts`):

- **instrument:** makes audio from events; a synthesizer or a sampler.
- **sampler:** an instrument that plays recordings it holds.
- **sequencer:** holds events of its own and plays them on its own, following a clock and its run (080's words; "transport" waits for the hub's glossary).
- **effect:** audio in, audio out, the in changed on its way out.
- **mixer:** several audio inputs to several outputs, its routing controlled.
- **interface:** audio into data for a computer, and back.
- **recorder:** records audio onboard.
- **control:** sends events that play or set other devices.

Synthesizer is not a role of its own: an instrument without samples is one, and its engines say which.
They are 012's item kinds one level up: an instrument turns events into audio, an effect (012's processor) audio into audio, a sequencer holds events.

### 2. Each role held with its evidence

A role is held from one of three sources, each with why (`HeldRole`, `rolesOf`):

- **driver:** a fact a driver already declares, read by `driverRoles`:
  - instrument: a voice that is not passed (068), or samples;
  - sampler: samples;
  - sequencer: a clock it follows (`clock.takes`, 080);
  - mixer: `Driver.mixer` (099), or more than one audio jack in passing to more than one out (053's `through`);
  - effect: one audio jack in passing to an out;
  - interface: tracks it records to a computer, or audio it plays from one, over USB audio;
  - control: a MIDI out.
- **said:** the person's word, for a device with no driver or a role its driver does not show.
- **probed:** what the device probe found (101): an instrument if a channel sounded, an effect if a tone was heard through it, a control if it sent anything.

A role its driver shows cannot be unsaid; one the person said shows as theirs, so a driver fact found missing is visible.

### 3. What a role means across the app

| Role       | Can do (Do, 091)                   | On it                    | For it                   | Probed by                                    | Checked by                      | In a setup                                     |
| ---------- | ---------------------------------- | ------------------------ | ------------------------ | -------------------------------------------- | ------------------------------- | ---------------------------------------------- |
| instrument | play, its patch's parameters       | patches, its slots       | instrument pages, scores | its notes, channel by channel (101)          | the soundcheck (097)            | an events in, an audio out                     |
| sampler    | load, record a sample              | samples in slots         | recordings, kits         | a slot played                                | its slots' fingerprints         | as an instrument                               |
| sequencer  | start and stop a run, its patterns | projects, patterns       | scores, cells pieces     | a clock started and stopped, its notes heard | the clock's check (080)         | a clock badge, as clock roles now              |
| effect     | its program, its CCs               | its programs             | processor pages          | played through (101)                         | gain and latency through it     | an audio in and out; a route into it needs one |
| mixer      | scenes, levels, sends              | its scenes, its projects | mixer presets            | the routing probe (099)                      | routing's tier (098)            | strips, sends, the routes through it           |
| interface  | record, play                       | —                        | —                        | the hearing check (101 §1), #121             | which input this computer hears | the computer's edge                            |
| recorder   | arm, record                        | its recordings           | —                        | its recordings listed                        | —                               | an audio in                                    |
| control    | learn its controls                 | its templates            | mappings                 | its sends watched (027)                      | its MIDI out heard              | an events out                                  |

None of these uses is built yet but the probe's; each is a place a role, once on a device page, can stand in for a list of drivers.

### 4. The owner's gear against its drivers

`src/core/devices/roles.test.ts` holds the owner's list against `driverRoles`:

- **Circuit Tracks:** mixer missing; its internal mix is not declared (its tracks to its outs).
- **EP-133:** effect missing (its input through its effects is not declared); interface more than the owner said (its driver declares USB audio, OS 2.5).
- **L6max:** effect and recorder missing; its EFX is no jack's passage, and recording to its card is a capability no driver fact holds.
- **NTS-1 mk2:** sequencer, effect and control missing; its driver declares no jacks and no clock.

Each is a driver fact to add, from a manual, filed as its own issue; until then, the person says it.

### 5. The word

"role" already names a voice's (pitched, drums, passed), a clock's (leads, follows, waits), a multitrack's and a cells part's.
A device's roles are written "a device's roles" in prose and `roles` on a device page; the hub's glossary needs the entry before the format key lands (the charter's rule 11).

### 6. Proposed to the format

A device page's `roles:` key, a list of the eight, holding what the person said; what a driver shows is never written.
It replaces 101's proposed `is:`, which held one of five; 101's controller is control, and its kinds are roles.

## Consequences

- Built: `src/core/devices/roles.ts` and its test; the device probe's plan and profile name a role (`as`) and the roles found (`roles`), its lines saying "Found to be an instrument and a control."; the probe view showing each role held, why, and the person's word as checkboxes, kept in this browser by device page; `tools/device-probe/e2e.mjs` checking both.
- Not built: §3's table beyond the probe; the badges in the setup graph; §4's driver facts.
- Awaiting the owner's word on `roles:`, and the hub's glossary entry for a device's roles.
