# 155 · An engine a device has, or this computer implements

**Date:** 2026-12-12 · **Status:** proposed, its first three steps, the fields and a model's voices built (the owner, 2026-12-12, on the report on fake, model and engine: "a driver for a regular device holds an engine as a 'capability' … it does not contain how to do it (because the device does it, the driver only translates)"; "an engine-driver layer for the host device holds an engine as an 'implementation' … because the Host-Driver contains the code how to do it, either as a standalone engine, or (our preferred approach) by an engine written in cells or interpreting its patches as cells"; "go ahead with the first steps as proposed") · Builds on [007](007-drivers-engines-transports.md), [112](112-a-driver-brings-a-model-of-its-device.md), [149](149-a-driver-is-hardware-plus-a-stack-of-layers.md) and [150](150-this-computers-page.md)

## Context

A driver's model (112) says what its device says and holds; a fake is that model on a transport in a test; an engine (007) is a sound model.
Engines were packages (149) with `heard: 'rendered' | 'device'` on the engine itself, and only cells and the browser's synth were registered: the Circuit Tracks named `circuit`, the NTS-1 `logue`, and no lookup found either.
How an engine is heard is not the engine's: the same Circuit patch is rendered by a Circuit Tracks, and could be rendered by this computer once code for it exists.
The Circuit engine's codec sat in `src/core/circuit/` beside the Circuit Tracks' file formats.

## Decision

- **A driver holds an engine one of two ways** (`EngineHold`): a device's driver as a **capability**, its device rendering the engine's patches and the driver only translating; this computer's driver as an **implementation**, holding the code that renders them here. `engineHold(driver, engine)` says which, from the driver being the host (`Driver.host`); `Driver.engines` stays a list of ids.
- **An engine says how this computer renders it** (`EnginePackage.implementation`: in cells' worker, or by Web Audio), never how it is heard; `heard` is gone.
- **This computer implements an engine by a layer of its own** (`implementsEngine(engine)`, id `engine:<id>`), refused for an engine with no implementation; cells and the browser's synth are two such layers.
- **Engines live in `src/core/engines/`**, beside the drivers and below them: `engine.ts` the type, one file or folder per engine, `ENGINES` every engine a driver names (cells, the browser's synth, `circuit`, `logue`, and the planned `dx7` and `bl00mbox`), a test refusing a driver's engine that isn't one.
- **The Circuit engine is `src/core/engines/circuit/`**: its id, its codec (a patch's 340 bytes, `patch.ts`) and its fields (`fields.ts`: where each stands, its range and default, its values' names, the editor's pages), its voices the instrument pages of engine `circuit`.
- **A device binds an engine's fields to its MIDI**: the Circuit Tracks' editor is the engine's fields, each with its CC or NRPN by field id (`circuit-tracks/editor.ts`), a test holding each binding to its field's range and default; the engine's fields name no message. The Circuit Tracks' packs, card and projects stay in `src/core/circuit/`, its files and not the engine's.

## Next, in order

1. Built: the Circuit engine's fields read from the patch's layout into the engine, the Circuit Tracks keeping each field's CC or NRPN as its binding.
2. Built: a model says its voices (`DeviceModel.voices()`, `ModelVoice`): each part that sounds, its channel, the keys held on it, its jacks and, where its driver says (`ModelSpec.voice`), its engine and the patch it holds; the Circuit Tracks' two synths the Circuit engine with their working memory, its drums none; the harness's `window.__fakes.voices`; a fake keeps its tone where nothing renders.
3. The Circuit engine implemented, preferably in cells: a patch read as a cells instrument and rendered by cells, the fields cells can't say listed as a model's `unmodelled` are; this computer then lists `circuit` as an implementation, so a Circuit patch is a voice of a performance with no device.
4. A virtual device: a model in a setup while its device is absent, its engines rendered by this computer; its own decision.

## Why

- **One engine, two holders**: a Circuit patch page is the same voice whether a Circuit Tracks or this computer renders it, so the engine is written once (007) and only the holding differs.
- **The host can't claim what it can't render**: a layer per implemented engine, refused without code, keeps This computer's voices honest.
- **A model and an engine stay apart**: the model holds a patch as the device does; sound comes from the engine that renders it, on a device or here.

## Consequences

- `hostVoices` reads the engines this computer implements; This computer's Manage shows a layer per engine.
- `CIRCUIT_ENGINE` and the patch codec are imported from `src/core/engines/circuit`; a driver's boundary allows it as an engine (`tools/drivers.test.ts`).
- The word **engine** is cells' too (its `engine/`, the language's compiler): the hub's glossary gets the distinction before this decision is accepted.
