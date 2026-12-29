---
name: driver
description: Write a new device driver for cell-universe, or grow one, as a package of its own (decision 144): read the maker's documents, declare the hardware, its jacks and passages, its firmware line's features, its model, register it and let the conformance suite check it. Use when the owner asks for a driver for a device, a new model of a family, or a fact a driver lacks (jacks, a mix, an effect, a clock, an identity).
---

# A driver, as a package of its own

A driver is a folder `src/core/devices/<package>/`, staged to be lifted to a repository of its own (decision 144).
It imports `../sdk` and itself, nothing else of the app (the cores at a tag and an engine it plays aside); the app reaches it through its `index.ts` alone, and the registry `src/core/devices/packages.ts` is the one place that names it.
`tools/drivers.test.ts` holds that boundary; `src/core/devices/packages.test.ts` checks every listed driver's facts, so a driver is checked by being listed.

Read first: [decision 004](../../../docs/decisions/004-writes-follow-others-and-need-a-way-back.md) (writes), 013 (devices), 053 (jacks), 077 (firmware), 126 (families) and 143 (packages); `src/core/devices/driver.ts` is the `Driver` with every field's words.

## 1. Sources before code

- Find the maker's manual, MIDI implementation, support page and release notes; fetch PDFs into the scratchpad and `pdftotext -layout` them (`curl -sSL -o …`). Note each fact's page: a page number is the printed one, found by the page footers around it.
- Where no vendor documents something, a community's notes are a source only if the owner accepts them (decision 126); say so in the fact.
- Every fact in code says where it was seen and whether it was **read** or **run on hardware** (`seen: "<doc>, p. N: \"quote\"; read, not run"`). Nothing is a guess: what is unknown is left out and said in `docs/devices.md`.
- A word another project uses differently goes in the hub's glossary first (yggi/music-commons `GLOSSARY.md`); a device's code is a **driver**, never a plugin.

## 2. The folder

```
src/core/devices/<package>/
  index.ts      its package: export const <NAME>_PACKAGE = driverPackage({ id: '<package>', label, drivers: [...] }) and what its views need
  driver.ts     its hardware (or a family and its models) and its stock firmware line, folded: foldFirmware(hardware, stock)
  jacks.ts      its jacks, `through`, and flows (mix, effects, recorder), each with its page
  parameters.ts its parameters (decision 074) and the messages that set them, where it has any
  remote.ts     its remote control (decision 020): parts, panel, face, voices, where it plays
  model.ts      what it would do as documented, for tests and fakes (decision 112), where it answers anything
  <package>.test.ts  its own facts: what a read sends and makes of a reply, against its model
```

Start from the nearest sibling: `nts-1/` for a synth with a manual (jacks, clock, parameters, remote control), `livetrak/` for a family of models (`hardwareOf`, decision 126), `ep-133/` for a sampler with a protocol core, `circuit-tracks/` for an engine and packs.
Every import from the framework is `from '../sdk'`; what the sdk lacks is added to `src/core/devices/sdk.ts` by name, never imported around it.

## 3. Declare, in this order

1. **Hardware** (`Hardware`, or `HardwareFamily` and `hardwareOf` for a model of a family): `id` (`<maker>-<model>`, lower case), `name`, `maker`, `recovery` (the way back if a write goes wrong: the maker's updater, a factory reset, or "none needed: nothing is written to it"), `ports` (MIDI port names by system, each `seen`; `[]` when its port's name is unknown), `audio` where it is an audio interface, `siblings` for its other ports, `identity` where it answers the Universal Device Inquiry (`{ manufacturer, family, model?, seen }` as `readIdentity` reads the reply: the generic driver hands a port answering so to it on Read), `documents`, `support`, `releases`, `look` (step 8), and `padGrid` where it has pads an atlas lays samples on (`PadGrid`, decision 103).
2. **Jacks** (`jack(id, label, connector, [inp('audio', 2)], seen)`), a USB jack `{ usb: true }` with what it carries; modes where a jack does one thing or another.
3. **What passes it**: `through` from an in stream to an out stream by key (`streamKey('inputs', inp('audio'))` is `inputs.audio.in`). Declaring `through` says *only* these pass; leave it out where unknown.
4. **Its inside** where documented: a groovebox's as its `graph` (decision 207), which its mix and what its inputs reach are then read from, never declared beside it (decision 198); else its flows (decision 142): its `mix` of tracks to outputs by their level and pan controls, `effects` an input passes through, a `recorder` onboard.
   - Where it has parts of its own mixed inside it, its **graph** (`graph.ts`, decision 207): nodes with rows and columns, a cell its parameter's id, and wires as text between them and its jacks (`#inputs`), so its page draws its Stage. `seen` says where it was read; `read` names each input's jack whose sound is documented to reach an output. `channelRouter` and `effectNode` write the two nodes most devices have. `nts-1/graph.ts` is the short example, `circuit-tracks/graph.ts` the full one; a device sound only passes through is its effects in turn (`zoom-ms/graph.ts`).
5. **The stock line** (`Firmware`): `base: MIDI_1_0`, its `removes` (`identity` where the maker documents no reply to the inquiry; `notes` where it plays none), `replaces` and `adds`, each a `Feature` `{ id, capability?, gives }`. A capability says what the app does, its `tier` (`read`, `spec`, `replay`), `standing` and `via`. Reads first; a write needs decision 004's tier, a snapshot of what it overwrites and the owner's word (stop and ask).
6. **Its model** (`model: (driver, options) => DeviceModel`, `parameterModel` with a `receive` for the requests it answers) where it answers anything: the tests and `tools/fakes/devices.mjs` speak to it. Give it options for what differs between units (a version, the patch it is on), and a stand-in port name where its real one is unknown.

7. **Its remote control and face** (decisions 020 and 047, `remote.ts`, `face.ts`) wherever MIDI reaches it at all: `parts` (each a channel, its default and range `seen`), `panel(channels)` the whole of it in one, `face(channels)` the device as it stands, `recall(link, channels)` where a documented request says what it holds (its answer as the messages that would set the controls), `programs`, `controls` (each documented CC, NRPN, note and program change by name), `impacts` (what a message does past its kind: a program change that loses an edit, a CC the device keeps), `voices` where it plays notes, and `leftOut`, what the vendor documents that it doesn't send, and why. It sends notes, CCs and program changes alone (`isLive`): never SysEx.
   - **The face** is a grid of named areas, rows as CSS writes `grid-template-areas`: `screen`, idle `keys` (`{ label, legend? }`, drawn and sending nothing: the controls MIDI doesn't reach, so the face still reads as the device), choice keys (`{ choice: id }`, what the face shows), and `part`s, each a webmidi panel by name (`{choice}` in its name for one per choice). Lay it out from the maker's part names and its pictures, name the page, and say it is not compared with the unit until it is. `look` is the case's colours as it looks, never a vendor's value.
   - The conformance suite holds that a package driver with a remote control has a face that stands (`faceProblems`), and that every control of it sends only live messages. `nts-1/face.ts` (sections chosen by buttons) and `zoom-ms/face.ts` (mostly idle: a patch and the tuner the only controls it takes) are the examples.
8. **Its look and its tools** (decisions 085 and 146): every package driver has a `look`, a likeness of 12 parts at most drawn after the maker's pictures, named in `seen`.
   - A view its page has past the remote control (a patch list, an editor, a mixer) is a tool: a feature gives it (`gives.tools`: `{ id, label, group, icon, roles, hint, online }`), so a release without the feature lacks it, and a block in `src/app/drivers/<package>/provider.ts` names it by `tool`.
   - A part of the look may open one tool (`tool: 'remote'`): the part that does it on the device (pads to the patches, faders to the mixer).
   - The conformance suite holds the look and its links (`toolProblems`); the app's test holds every tool to a view.

A read is `read(link)`: `link.request(bytes, fits, ms)` waits for the first message that fits, SysEx or a channel message (a program change in answer, as the MS-70CDR's current program is), or `null` in time; say what did not answer in `problems` and keep only what was read. Report the release as `firmware: '<line>@<version>'` where the device says it, and `identity` where it answered the inquiry.

### A device with no known port name

Leave `ports: []` and declare `identity`: the generic driver finds it, its Read asks who it is, and the app hands its page to the driver it answers as (`driverByIdentity`, `claimed`). `model.test.ts` checks that path for every such model. The MS-70CDR (`zoom-ms/`) is the example.

## 4. Register and check

- Add `<NAME>_PACKAGE` to `DRIVER_PACKAGES` in `src/core/devices/packages.ts`, and `export * from './<package>/index'` in `src/core/devices/index.ts` where the app needs its exports.
- Take it out of `planned.ts` if it was planned there.
- Its own test file: each read's bytes, a reply read, its roles (`driverRoles`, decision 102) as the owner names them in `roles.test.ts`'s `OWNER`, a setup that routes through its jacks where the issue asks (`src/core/setups/`).
- `npx vitest run src/core/devices tools/drivers.test.ts` while iterating; `npm run verify` before a push.
- Where it is found, read or played in the app, an end-to-end run `tools/<package>/e2e.mjs` against its model (`page.addInitScript(fakeDevices, [{ driver, options }])`, `tools/zoom-ms/e2e.mjs` the shortest), listed in `docs/e2e.md`; run it, and look at its pictures (`SHOTS=<scratchpad dir>`) before saying it works.

## 5. Its views (only when asked)

The app's blocks for it are a provider in `src/app/drivers/<package>/provider.ts`, listed in `src/app/drivers/index.ts`; it imports the driver from `../../../core`. A sampler or a remote control needs none: they are drawn from what the driver declares.

## 6. Write it down

- `docs/devices.md`: a section for the device, each fact with `[read in docs: …]` or `[seen on the owner's unit, date]`.
- A decision only where something was chosen (`docs/decisions/NNN-slug.md` and its line in `docs/MEMORY.md`); a driver that follows this skill needs none.
- The pull request lists what was read and what waits on hardware (cell-universe#60).
