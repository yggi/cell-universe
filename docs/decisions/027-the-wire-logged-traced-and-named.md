# 027 · The wire logged, traced and named: a MIDI log, traces as pages, a tap for a vendor's tool, controls by name

**Date:** 2026-12-05 · **Status:** proposed (asked for in the owner's words, 2026-12-05: "tooling for recording traces … maybe built-in as a general purpose midi logger / recorder / analyzer. useful application: learning CCs for circuits midi templates. channels, ccs and other messages from known devices (driver or learned) as 'smart tags', not just a magic number, but a name, device relation, etc. this prepares for routing and setups. check how this sits along universe and webmidi") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [020](020-live-control.md), [022](022-documented-is-done-persistent-is-asked-risky-is-off.md)

## Context

Two writes wait on a recording of a vendor's tool (decision 004's third tier): a pack sent to the Circuit Tracks without Components (cell-universe#5), and a sample or a layout written to the EP-133 as Teenage Engineering's sample tool writes it.
KO-Multitool records the EP-133's traffic as `ko133.trace/1` files (yggi/ep133-sysex `traces/README.md` @ v0.3.0, read), but nothing recorded a vendor's own web tool, nor this app's own traffic.
A device's controls were numbers: the remote control binds a knob to `CH 1 · CC 74`, and nothing told a person, or a later setup, that it is Synth 1's filter.

## Decision

- **A MIDI log** (`#/midi`, `src/app/midilog.svelte.ts`): every message both ways, what any input brings and what the app sends through any output it hands out, told in words (webmidi's `describeMessage` since v0.17.0, through `src/core/midi/describe.ts`), filtered by direction, port, kind and words, the clock and active sensing hidden unless asked; the last 2000 kept.
  It only listens: the send it sees is the browser's own behind a proxy that looks at `send` and passes it on (`src/web/midi.ts`, `tap`), so no byte, time or order on the wire changes.
- **A trace is a recording of the wire**, `midi-trace/1` (`src/core/midi/trace.ts`): `{ schema, capturedAt, app, origin?, note?, messageCount, messages: [{ t, dir, port?, hex }] }`, the times in milliseconds from its start; a reader takes KO-Multitool's `ko133.trace/1` as it is, whose messages are the same `{ t, dir, hex }`.
  Recorded in the log, imported as a file, or saved by the tap, it is kept as a page, `kind: data`, `format: midi-trace`, beside its `.midi-trace.json` under `traces/`, its `source` the device it was recorded from; its page reads it (messages by direction, kind, port and SysEx maker; each told, a SysEx whole on a click).
- **The tap** (`src/app/tap.ts`): a script a person pastes into the console of a vendor's web tool (Novation Components, Teenage Engineering's sample tool); it wraps `MIDIOutput.prototype.send` to record what the tool sends, unchanged, listens to every input for what the device answers, and saves a `midi-trace/1` file. It sends nothing. A trace from it is what decision 004's third tier asks for before a driver writes what the tool writes.
- **A control has a name** (webmidi's `NamedControl` since v0.17.0, its decision 016; at v0.18.0 its parts too; `src/core/midi/controls.ts` keeps how a page writes it): a name, its part (Synth 1, the drums, the project), its channel (1–16), its kind and number (every kind webmidi names: `cc`, `cc14`, `note`, `nrpn`, `rpn`, `program`, `bend`, `pressure`), its source (`driver` or `learned`), and what its values mean where they mean something.
  A driver names what its vendor documents (`RemoteControl.controls`): the Circuit Tracks' macros, its patch, drum and project parameters (CC and NRPN), its drum notes and program changes; the EP-133's CCs and its pads in each group; each on the channels its remote control was set to.
  The rest are **learned**: in the log, _Learn controls_ folds what a device sends into one row per control (a knob turned as one CC with its range, an NRPN's selection and data entry as one NRPN), and a row named is kept on the device's page, `controls:`, a list of `{ name, part?, channel, cc | cc14 (its MSB, 0–31) | note | nrpn | rpn ("msb:lsb") | program | bend | pressure: true }`. A learned name wins over a driver's.
  Amended 2026-12-06 (the owner: "names on device pages and parts from learned controls"): a page keeps every kind the learner hears, the bend, pressure, RPNs and 14-bit CCs among them, not only CCs, NRPNs, notes and program changes; and a learned control's part, given on the device's page (_Part…_), names its channel in the log before the driver's part does (webmidi's `partsByChannel`), as a learned name comes before a driver's.
  The log labels what it hears with them, by the device a port belongs to; a device's page lists them, a learned one renamed or let go there.

## Where it sits: cell-universe, webmidi, the hub

Read in yggi/webmidi @ 607ac91 (v0.15.0), not run: its core reads channel messages (`readChannelMessage`, `ParameterReader` for NRPN) and keeps setups, each output's `DeviceProfile` (`src/core/setups.ts`: drums, bend, MPE, latency, by port name; its decision 002); its panels bind a control to a number (its decisions 005, 014). It has no log, no trace, and no name for a controller.

- **What is generic is webmidi's to own, later**: a message told in words, the NRPN follower and the learner, the named control as a type, and a log's ring of `{ dir, port, data, time }`, are the same for Cell studio, Jambot and KO-Multitool. They are written here first, pure, with no import webmidi lacks, so they can be lifted whole; a setup's `DeviceProfile` could then carry a device's named controls, and a route say _Synth 1 · Filter_ where it says _CH 1 · CC 74_ now. That is webmidi's decision, proposed to it, not taken here.
- **What a device is stays here**: a driver's vendor-documented controls are cell-universe's drivers' knowledge (decision 013), and learned names are kept on the person's device pages, the library's own files (decision 005).
- **The trace's schema is a candidate for the hub's contracts**: `midi-trace/1` is `ko133.trace/1` without the EP-133 in its name, with a port per message; KO-Multitool, cell-universe and the tap would share one reader. Proposed to the hub, not taken here.

## Consequences

- The library's format gains a key and a word: `controls` on a device page, and `midi-trace`, a `data` page's format (docs/format.md). A reader from before keeps the key as it is written and reads a trace page as data of an unknown use.
- A trace is a fact's source (decision 004): a driver's write that follows a tool names the trace page it follows, and the trace names the tool's page (`origin`) and when.
- Hardware has not run the log, the learner or the tap yet: each was run against a fake Web MIDI, in the tests (`src/core/midi/log.test.ts`, `src/app/tap.test.ts`) and in the browser.
- Routing by name (a setup's row bound to a named control) is the next step, in webmidi once it takes the names.
