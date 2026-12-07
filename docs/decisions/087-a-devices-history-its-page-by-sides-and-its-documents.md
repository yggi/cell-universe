# 087 · A device's history, its page by sides, and its documents

**Date:** 2026-12-07 · **Status:** proposed · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [017](017-three-panes-and-a-dark-instrument.md), [034](034-the-shell-asks-providers-answer.md), [037](037-a-page-is-its-blocks-a-driver-is-a-provider.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md), [081](081-a-generic-driver-and-a-devices-ports-told-apart.md) and [085](085-a-devices-look-and-the-app-at-a-glance.md); its hardware round is cell-universe#60, its documents cell-universe#81

## Context

At the third hardware round (cell-universe#60) the owner found the device pages "way to long", every Read a new snapshot page listed beside the library's own pages, and asked to "rework the snapshots as a more internal mechanism. snapshots have a from and to-timestamp, unchanged since last snapshot just updates to-timestamp to now. snapshot changes are used to generate a history/timeline what was changed. should align with the single device state logic."
They asked for the NTS-1's first port to be researched "combined with the auto-downloading documentation for devices in the driver functionality", and for the page to continue the tree's split into what is on a device, what is for it and what is done with it.

## Decision

1. **A snapshot is a span of its device's history**: `taken` is when it was first seen so and `until` when it was last seen unchanged; what it holds is its facts, its slots' placements and its parameters' values as the device's state knew them (`parameters`, decision 074, read, heard, sent or said; never assumed).
2. **Keeping a device's state compares it with its last snapshot** (`devices.keep`, `src/core/devices/history.ts`): the same, and only that snapshot's `until` moves to now; otherwise a new snapshot begins. A parameter no longer known is no change: unknown is not a value.
3. **It is kept on each Read, before each write of what the write overwrites (decision 004), and once the device's state has stayed still for 30 s** (`SETTLE_MS`); a part's keep (a synth's patch before it is replaced) holds the other slots and the facts as the last snapshot did.
4. **Snapshots are the app's own record**: written outside the history of changes the person undoes, left out of the tree, every list and a device's Related; read on the device's page as its **History**, the spans newest first, each with what changed from the one before in words (a slot put in, taken out or holding another thing, a fact said otherwise, a parameter by its name and its values as its domain says them).
5. **A device's page shows one side at a time**: a block may name its side (`side` on a block, decision 037): **On it** (what it holds, its samples, its history), **For it** (its documents, the pages kept for it, where a drum score's drums land) or **Do** (its remote control, its mixer, its patch editor, its audition, its named controls); its card stands above them, Do first while it is there to be done with, else On it; the side chosen is kept for the visit.
6. **A driver declares its maker's documents** (`documents` on its hardware, `src/core/devices/documents.ts`): title, kind, the maker's address and the page listing it, format, version, language, where its MIDI is, whether the maker's server lets another page fetch it, and when it was seen; listed on the device's For it side.
7. **Keep fetches a document into the library on the person's click alone**: the browser's fetch where the maker allows it (Focusrite's reference guide does), else the document opened to be downloaded and the downloaded file taken in; kept as a `data` page under `documents/<driver>/` with the file beside it, `driver` and `document` naming it, one change with an Undo, for each device of that driver (decision 034).
8. **The NTS-1 mkII's identity reply is Korg's documented one**, family `73 01` and model `01 00`, named on Read as its product; Korg documents no second USB MIDI port, so what its first carries stays to be seen on the unit.

## Why

- **A snapshot that repeats the last one is noise**: moving `until` keeps one page per span, so the library holds as many pages as the device had states, and a span says how long it was seen so.
- **One state, one record**: what the remote control, the mixer, the wire and a Read know is decision 074's state; keeping it whole in the snapshot makes the history the same story the pages draw.
- **Internal is not hidden**: the files stay ours and readable (decision 005), the history reads them, and nothing a person makes is mixed with what the app records.
- **Sides shorten the page without losing anything**: the tree already splits a device into On it and For it, and a person on a device page wants one of the three at a time.
- **A fact names its source**, and the source is a document: declaring them beside the hardware makes them findable from the device, and keeping one makes it outlive the maker's address.
- **Makers' sites mostly refuse a cross-origin fetch** (Korg's CDN, Zoom's, teenage.engineering send no CORS header, seen 2026-12-07); a download by hand taken in is the honest fallback, and nothing is fetched behind the person's back.

## Consequences

- `until` and `parameters` on a snapshot, and `driver` and `document` on a data page, are keys a reader keeps without reading: version 6's, not a new version ([format.md](../format.md)).
- Snapshots written before this one have no `until` and no `parameters`: each is a span of one moment, and the next keep compares with it.
- A document kept through the bridge or the local stack, which no CORS stops, is a follow-up; so is reading a kept document's MIDI chart into a driver.
- The settling keep writes a page per span of a device turned by hand; how many a long session makes is to be seen on hardware (cell-universe#60).
