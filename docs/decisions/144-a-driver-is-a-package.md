# 144 · A driver is a package: one door in, one door out, and a skill to write one

**Date:** 2026-12-12 · **Status:** accepted (the owner, 2026-12-12: "prepare for a decoupled plugin structure, as if preparing to lift device drivers to their own repos; make it easy and straightforward to write a new device driver, add a skill for it") and built · Builds on [007](007-drivers-engines-transports.md), [013](013-devices.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md), [112](112-a-driver-brings-a-model-of-its-device.md) and [126](126-a-hardware-family-its-models-and-the-firmware-on-them.md)

## Context

A driver's folder imported some twenty of the framework's modules by their paths, and the format's, MIDI's and audio's beside them; the registry named each driver's file in `index.ts`; a core file reached into the EP-133's face.
Nothing said what a driver may use, so nothing could be lifted out without reading every import, and a new driver was written by copying a sibling and guessing which of its parts were the framework's.
Decision 126's families, its `hardwareOf` and the generic driver's hand-over by identity were accepted and not built, and the MS-70CDR (#207) waited on them.

## Decision

### 1. One door in: the sdk

- `src/core/devices/sdk.ts` is all of the app a driver may import: the `Driver` and its facts, jacks, flows, clock, look, documents and releases, firmware and MIDI 1.0, identity, parameters, remote control and face, voices, drums, samples, mixer, impacts, models, and the few pieces of the format, MIDI and audio a driver reads or writes.
- A driver's folder imports `../sdk`, itself, the cores it speaks through at their tags (`@yggi/ep133-sysex`, `@yggi/webmidi`) and an engine it plays (decision 007: the Circuit Tracks' `src/core/circuit/`), nothing else.
- What a driver needs that is not in the sdk is added to it by name: the sdk is what a lifted driver's package would depend on.

### 2. One door out: its index and the registry

- A driver's folder is a **driver package** (npm's sense, the word the family uses for its packages): its `index.ts` exports a `DriverPackage` (`driverPackage({ id, label, drivers })`, its id its folder's name) and whatever its views need.
- `src/core/devices/packages.ts` is the registry, the one place a driver's folder is named: `DRIVER_PACKAGES`, and `DRIVERS` built from them and the framework's own (the soundcard, this computer, the generic MIDI device, the planned).
- Nothing outside a driver's folder imports past its `index.ts`; the app's views of a driver sit in `src/app/drivers/<package>/`, named as its package.
- `tools/drivers.test.ts` holds both doors; `src/core/devices/packages.test.ts` holds every listed driver to the same facts (each named where seen, its passages and flows between its own streams, its controls its own, its firmware folded on MIDI 1.0, its model made on ports of its own, its models of one family), so a new driver is checked by being listed.

### 3. Decision 126, built

- `HardwareFamily` and `hardwareOf` in `firmware.ts`; `Driver.family`; the LiveTrak's models folded from `LIVETRAK_FAMILY`, with no other change.
- `Driver.identity` (an `IdentityMatch`): what a device answers the Universal Device Inquiry with; `driverByIdentity` finds the driver an identity is.
- The generic driver's read keeps the identity it read (`DeviceState.identity`); a device page the generic driver read is handed to the driver it answers as (`setDriver`, its driver's tag with it, with an Undo), and a port the generic driver found is that driver's once its page is (`claimed`).
- A read's link hears channel messages as well as SysEx, so a reply that is a program change is heard (`linkOver`'s `channel`).

### 4. The skill

`.claude/skills/driver/SKILL.md`: the sources first and each fact's page, the folder and its files, what to declare in which order (hardware, jacks, passages, flows, the stock line, the model), a device known by its identity alone, registering, the tests and the end-to-end run, the docs.
It was tested by writing the MS-70CDR's driver with it (#207), and grew by what that taught: a reply that is a channel message, a device with no port's name, the end-to-end run against its model.

## Consequences

- The MS-70CDR is a driver (`src/core/devices/zoom-ms/`): its jacks, its passage, its identity, its read, a patch recalled by program change, a model, `tools/zoom-ms/e2e.mjs`; the owner's setup routes SUB OUT through it and back on INPUT 8 to the computer (`channels.test.ts`); `planned.ts` loses `zoom-ms`.
- The barrel `src/core/devices/index.ts` still re-exports each package's index for the app; lifted, those become the package's imports.
- The Circuit Tracks' engine (`src/core/circuit/`) is shared with the library's compose and render, so it is lifted as an engine package of its own, or with the driver and imported by them.
- The app's pad arrangements (`src/core/audio/arrangements.ts`) still name the EP-133's and the Circuit Tracks' pads; a driver declaring its pads' arrangement would end that.
- A device page's notes written when it was added still say what found it; the hand-over changes its driver and tag, not its prose.
