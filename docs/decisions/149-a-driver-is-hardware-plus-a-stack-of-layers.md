# 149 · A driver is its hardware plus a stack of layers

**Date:** 2026-12-12 · **Status:** proposed (the owner, 2026-12-12: "moving 'this computer' towards a regular device using a host-driver with cells as (one of) its engines, while building out the drivers-as-plugins infrastructure and drivers-as-stacked-functionality approach"; "yes, start the work with the driver layers") and its first step built · Builds on [007](007-drivers-engines-transports.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md), [078](078-this-computer-is-one-device-its-interfaces-its-ports.md), [144](144-a-driver-is-a-package.md) and [146](146-a-driver-declares-its-tools-and-its-look-opens-them.md)

## Context

A `Driver` is some forty optional fields.
Decision 077 already stacks them: a firmware release is a chain of features, each a partial driver, folded down the chain.
But the fold was `Object.assign`, so a feature giving a field an earlier one gave won silently; only parameters (by id) and tools (gathered) had rules of their own.
This computer's driver (`local`, decision 078) was a literal with its capabilities in words and nothing it does declared: the clock it leads, its keys, its recorder, the output and the engines it hosts (cells, the browser's synth) are the app's, around the string `computer`.
The owner asked for this computer to become a device like the others, a host driver with cells as one of its engines, and for drivers as stacked functionality; decision 007's traits (`SampleStore`, `ControlSurface`, `Audition`, …) were never more than fields.

## Decision

- **A layer** (`Layer`, `src/core/devices/layers.ts`) is one thing a device does: its id, a capability in a line, what it gives the driver, the layers it stands on (`requires`) and the fields it takes over from a layer below (`overrides`). Decision 077's `Feature` is a layer, so a firmware release is one source of layers.
- **One merge table** (`MERGE`) says, field by field, how layers combine: `engines` gathered each once; `parameters` gathered by id, a later one in the earlier one's place (decision 074); `tools` gathered by id, one id twice refused (decision 146); every other field given by one layer, or taken over by a later one that says it `overrides` it. A field added to `Driver` gets its rule there before a layer can give it.
- **`stackOf(hardware, layers)`** is the driver: the gifts combined, the hardware over them, a capability for each layer that names one. A stack with a problem (`layerProblems`: a layer twice, one standing on a layer not below it, an override of nothing, a field or a tool given twice) is refused, as a firmware chain naming what it lacks is; every driver is built when its package is imported, so every test refuses one.
- **`foldFirmware`** is `stackOf` over a release's features, its `firmware` beside.
- **This computer's driver is a stack**: its hardware (`COMPUTER_JACKS`, its look, no ports) and four layers, its own interfaces, its output, who chooses the output, its takes, each its capability and giving nothing yet.
- The word is **layer**, never plugin: per-device code is a driver (decision 007), a driver a package (decision 144).

## Why

- **A conflict said, not lost**: two features giving `samples` was a silent override; now it is a test's failure naming both.
- **Shared parts once**: a sampler, a clock, a mixer, a remote control become layers the sdk can make, a driver writing only its transfer details, so the app's providers can key on a layer, not a driver's id (the shared sample management, decision 148).
- **This computer like any device**: what it does moves onto its driver a layer at a time, with no change to the library's pages.

## Next, in order

1. Built: this computer's driver a package (`src/core/devices/local/`, listed in `DRIVER_PACKAGES`), `Driver.host` saying it is the computer the app runs on (the Drivers view shows the browser's facts by it), its clock a layer (it takes and sends MIDI clock over USB, never passing one on), so a setup's clock paths read it as any device but for pulses heard on its interfaces. `host.ts` stays the framework's, the sdk naming its words, since every capability's `needs` reads them. Its keys, recorder and tools wait for a view of their own: the computer has no page yet.
2. Built: this computer named in one place (`isHost`, `hostLeads`, `hostWords`, `endTitle` beside `COMPUTER` in `src/core/format/library.ts`): every test of an end against `computer` in core and the app is `isHost`, every title of one `endTitle`, `This computer` within a sentence `this computer` (once `the computer` in a setup's words); the format's reading and writing still say `computer` alone, so a computer's own page can later answer `isHost` with no page changed.
3. Built: engines as packages (`EnginePackage`, now `src/core/engines/`, decision 155): an id, what it is, how its voices are heard (since decision 155: whether this computer implements it), which pages are its voices (cells: an instrument pitched, a kit drums, a processor passing notes on) and its voices that are no page (the browser's synth); this computer's `engines` layer hosts cells and the browser's synth; their voices grouped under This computer wherever a voice is chosen (`hostVoices`), a voicing's `to` read as before; the planned `cells` driver gone.
4. The sampler layer, over decision 148's sample store.
5. One registry of a package's views and providers in the app.
6. Pages keep `computer` as the computer the app runs on, so a setup works on any; a computer's own page waits for a decision of its own.

## Consequences

- `engines` given by several features are gathered (no driver gave them twice).
- `Feature` and `FeatureGives` are `Layer` and `LayerGives`; the sdk exports `layers.ts`.
- `LOCAL_LAYERS` names this computer's layers: its interfaces, its output, who chooses it, its clock and its takes.
- A package's driver that is the computer itself needs no port, identity or firmware line (`packages.test.ts`).
