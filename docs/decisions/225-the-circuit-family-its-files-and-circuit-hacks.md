# 225 · The Circuit family's files, and Circuit Hacks as a layer

2027-01-01 · Proposed (asked for by the owner on [#5](https://github.com/yggi/cell-universe/issues/5): load and store for packs, projects, scenes and patterns, sorted into the Tracks and Circuit Hacks, over a layer the Circuits share) · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md), [087](087-a-devices-history-its-page-by-sides-and-its-documents.md), [126](126-a-hardware-family-its-models-and-the-firmware-on-them.md), [148](148-a-samplers-pull-shared-the-circuit-tracks-over-its-file-protocol.md) and [218](218-a-devices-card-by-path.md)

## Context

A Circuit Tracks' packs could be read from its card and built for Components, and its loaded pack's samples pulled over USB, but nothing could be sent to it.
Circuit Hacks' code speaks the whole file protocol, and the owner takes it as this device's source for writes (2026-12-12).
The same protocol, with another product byte, is the Circuit Rhythm's, and much of it the first Circuit's.
The owner's unit runs the Circuit Hacks firmware, which keeps patches of its own synth in the padding of the patch banks: Components' _Send pack_ erases them.

## Decision

1. **Three layers, by whose fact it is.**
   - The **family** (`src/core/circuit/`): the models by product byte (`family.ts`), the file protocol as a function of it (`files.ts`), what a pack holds and how files are put in it (`usb.ts`), projects, scenes and patterns (`project.ts`, `project-edit.ts`), patch banks (`bank.ts`).
   - The **Circuit Tracks** driver: the protocol bound to its product byte, its templates, its model.
   - **Circuit Hacks**, a firmware line of that driver with two layers of its own (`src/core/devices/circuit-tracks/hacks.ts`): its own-synth patches, and its longer projects. They are offered where the device's page says it runs that line.
2. **A pack's file is a placement**, its slot `packs/<pack>/<part>/<number>`, as a microcell's card's is its path (decision 218). A backup is a snapshot, and one of an unchanged pack reads nothing again that the device's CRC-32 shows is the same.
3. **Every write is the same five steps**: compare by CRC-32, read and keep what will be lost, write, check the CRC-32 the device then gives, and put back what was kept where that fails. Asked first, and each change has its Undo.
4. **A bank is edited in one record, from the bank as it is on the device at that moment.** Its padding, where Circuit Hacks' patches are, is carried over byte for byte, on any firmware.
5. **A pattern or a scene is put by changing its project's file.** A scene brings its patterns into ones the project has free, and is refused where there are too few; it never overwrites a used one. A score put as patterns says first what has no place in them.
6. **One file session at a time.** One found open is not entered for a write, and the person is offered to end it, since a second open damages the project in RAM.
7. **The internal memory takes projects alone**, as Circuit Hacks' own tool does.

## Alternatives

- Sending a pack whole, as Components does: it erases what the pack page doesn't know of.
- Circuit Hacks as a driver of its own: everything of the Tracks would be said twice (decision 077).
- A driver for the Circuit Rhythm now: the family layer carries its product byte, but nothing else of it has a source read here.

## Consequences

- Built: the _Packs_ page under Edit, a page of its own since a pack holds both what it plays with and what it plays (the owner, 2027-01-01: "packs goes to edit, not manage"; `src/app/drivers/circuit-tracks/Packs.svelte`), and _Put on…_ beside a MIDI template kept as a page.
- A project's send is held byte for byte to a recording of Components' (`fixtures/circuit/components-sends-a-project.syx.gz`), and a scene's layout to a project saved by a device (`scene-3-to-6.ncs.gz`), both from namirsab/circuit-tracks-tools @ f064cee (MIT).
- The device says which build of Circuit Hacks it runs only from Beta 5.47 on; silence is not taken as proof of Novation's firmware.
- Circuit Hacks' Beta 7.60 holds 128 samples a pack; 64 are reached here.
- Read and simulated, not run on a unit (#60).
