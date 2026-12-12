# 145 · A device's knobs kept as a preset a setup loads, and no page takes another's place

**Date:** 2026-12-12 · **Status:** accepted (the owner, 2026-12-12: "macro state (knobs positions etc) of a device/device program/device instrument/patch should be savable as a preset and available for a setup"; "prevent pages from being saved under the same name and path") and built · Builds on [056](056-a-mixer-set-presets-and-scenes.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md) and [144](144-a-driver-is-a-package.md); answers #220's item 3

## Context

A setup already loads a device's `slot` and then a `preset`, a page whose `parameters` set its driver's parameters by id (decision 074), and the L6max's mixer kept what it heard as such a page (decision 056).
Nothing else could keep what a device's knobs were set to: the Circuit Tracks' macros turned on its face were known this visit and lost after it (#220's item 3).
Keeping a Circuit Tracks patch a second time named its page by the same hash and wrote over the first; saving a page whose name was taken wrote over it unasked.

## Decision

### 1. A device preset

- What a device's state knows of its driver's parameters (heard, sent, read or said; never assumed), of the parts the person ticks, is kept as a page under `processors/presets/`: `kind: processor`, `engine` its driver's id, `stream: audio`, `source` its device, `parameters` by id, tagged `device-preset` and its driver (`src/core/setups/presets.ts`).
- These are the keys decision 056 gave the L6max's mixer preset; no key is new and the format's version stays 7.
- The parameter a part recalls its program by (`recalls`) is left out: a setup's `slot` recalls that program first, then the preset sets its knobs, so a preset kept on a program, an instrument or a patch is loaded beside it; the program it was kept on is said in its prose.
- It is kept from the remote control (`Keep as preset`, `src/app/drivers/KeepPreset.svelte`), any driver with parameters; its page shows its values in its driver's words and sends them to a device of its driver as a setup's load is, asked once with an Undo (`DevicePreset.svelte`).
- A setup's preset picker offers it already: any page whose `parameters` name the device's parameters.

### 2. No page takes another's place

- A change says which of its writes are new pages (`Plan.creates`); one whose path holds a page or a file already is refused whole, nothing written.
- A new page's title is one no page of its folder has (`freeTitle`: `Bass`, `Bass 2`), so a list or a picker names each once; its name stays free by `freeName` as before.
- A Circuit Tracks patch kept again is the page already kept, by its hash: said so, nothing written.

## Consequences

- The kept presets, the setups saved, the performances kept, the L6max's presets and the Circuit Tracks' patches kept are each refused where their path is taken.
- Left: a preset kept beside a patch page and loaded with it whenever the patch is (#220), and a preset's values sent per part from a device's own page; both after the owner uses this.
