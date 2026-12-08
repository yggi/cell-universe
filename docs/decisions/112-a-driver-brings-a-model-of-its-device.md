# 112 · A driver brings a model of its device, and one harness makes it a fake

**Date:** 2026-12-08 · **Status:** proposed (the owner, 2026-12-07, in cell-universe#82: "joining the driver up with our fake/mock devices. can be used for state modeling, verifying expected behavior, discovering and helping with setups.") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [013](013-devices.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md) and [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md)

## Context

Each end-to-end run and each driver's test wrote its own fake of a device: `tools/circuit-tracks/fake-device.mjs`, `fakeL6max` inside `tools/livetrak/e2e.mjs`, a `Link` in the Circuit Tracks' tests, ep133-sysex's `FakeDevice`, the fakes of `tools/mcp/*-e2e.mjs`.
Each stubbed Web MIDI itself, held what its run needed and said nothing of where its behaviour came from, so a fake could drift from its driver's facts unseen.

## Decision

### 1. A driver may bring a model

- `Driver.model(driver, options)` makes a `DeviceModel` (`src/core/devices/model.ts`), pure, in `src/core/devices/<driver>/model.ts`, given by a firmware's feature (077) as its parameters are.
- A model takes the messages the computer sends one of its ports and returns what the device sends back; it holds a #62 state (074), changed by what it is sent as the app's `follow` changes the app's, a recall forgetting what it sets.
- It is operated by hand as the device is: a parameter set on it (sent as it sends it), a part's channel set on it or in its maker's tool, and its own (the Circuit Tracks' track chosen).
- It says which audio outputs sound while a note is held, the jacks its driver declares.
- Each behaviour names its source, as a driver's facts do; what isn't documented isn't modelled, and `unmodelled` says it in words.
- It knows its ports as a system lists them and its audio's label, so `discover(portsOf(model))` is what the device would look like plugged in; its tests hold each model found by its own driver, its siblings its own.
- No timers: a time comes in as an ISO string, as it does for `follow`.
- `parameterModel` builds one from a driver's parameters, channels and notes; a driver adds only its SysEx and its own operations.

### 2. One harness

- `modelLink(model)` is a model as a driver's `Link`, for vitest: a request answered at once by the first reply that fits.
- `tools/fakes/devices.mjs`'s `fakeDevices` is any models on Web MIDI for Playwright: each port an input and an output of its name, what is sent kept in `window.__sent` and, by port, `window.__fakes.log`; `window.__fakes.operate`, `emit` (what the device sends that its model doesn't, such as its sequencer's clock), `state` and `sounding`.
- It lists an interface's model by its audio label (`enumerateDevices`), its input (`getUserMedia`) a tone while a model cabled into it sounds on the jacks named: at 440 Hz, or at the held key's pitch some cents off, at a level the run says; `window.__fakes.plug` pulls a cable or plugs it in. A model's `pitches` are the keys it holds that sound.
- A fault a test needs (a synth that answers nothing, a load not taken) is the test's wrapper around the model, never the model.

### 3. The first models, and what follows

- The Circuit Tracks': a patch per synth answering the dump request and taking Replace Current Patch, its patch following the CCs mapped to its fields, its parameters, a track chosen said, its synths' notes and the drums' keys sounding on its outputs and headphones.
- The L6max's: its three ports, its mixer's controls and scenes on its channel, sent as moved.
- The EP-133's, around ep133-sysex's captures: the identity inquiry and GREET answered as a unit was recorded answering, its file commands (LIST, STAT, METADATA GET, GET, PLAYBACK) over the sounds and pads it is given, its 48 keys sounding on its output and over USB; its driver's tests, its run and the agent's device tools' run on it, a STAT answered for another node a test's wrapper; `tools/ep-133/sounds-device.ts` goes.
- `modelTransport(model)` is a model as the byte transport a protocol's session opens over, its replies on a promise; a device's replies reach Web MIDI after its `latency`, 5 ms by default and 0 for the EP-133, whose reads are many round trips, as its fake answered.
- Its Circuit Tracks and L6max runs, the seed's, the overview's and the clock's run on them, as before; the Circuit Tracks' working-memory tests run against its model.
- The soundcard's, any interface by the label it is given, its inputs the computer's and the computer's its outputs, as its `through` says; the setups', soundcheck's, home's and the agent's setup tools' runs on it with the Circuit Tracks', their four copies of one Scarlett gone.
- A sequence rehearsed (`src/core/agent/rehearse.ts`, the agent's `rehearse_sequence`): run_sequence's steps planned as it plans them and played into fresh models of their devices on the channels set here, nothing sent and nothing asked; what each would hold set (beside what the app knows), answer and sound, on which jacks and when, which takes would hear it, what was not rehearsed, and what run_sequence would ask first.
- Still to come (cell-universe#82): the probe's and the device probe's fakes; a model added to a setup as a device not plugged in, its paths found and a failing check compared with what it says should arrive.

## Consequences

- A driver's tests and its runs speak to one device, so a change to its facts reaches both.
- A hardware run (cell-universe#60) that differs from a model is a finding against the model's source.
- A model is no proof: it is what the documents say, run against the driver that read the same documents.
