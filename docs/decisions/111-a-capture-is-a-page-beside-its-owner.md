# 111 · A capture is a page beside its owner, its changes shown before it is kept

**Date:** 2026-12-08 · **Status:** proposed (the owner, 2026-12-08: "1) one page with a clear delta 'what has changed from the existing setup' list before saving, like the sample editor. 2) with the owner. check is the tool, the pages describe the setup 3) show them 4) keys are good — go ahead") · Builds on [005](005-the-library-is-a-folder-of-pages.md), [098](098-a-setup-checked-in-three-tiers-each-evaluated-captured-and-verified.md), [099](099-the-probe-maps-a-setups-routing-through-its-mixer.md), [101](101-a-device-probed-evaluated-captured-and-verified.md) and [109](109-checks-one-page-of-declared-checks.md)

## Context

The probe's routing map (099) and a device's profile (101) were kept in this browser alone, waiting on the format (098 §4, 101 §4, 109 §5).
A capture kept there is lost with the browser's storage, can't be synced, read in SilverBullet or by an agent, and isn't the library's.
A capture replaced what was kept without saying what changed.

## Decision

### 1. One page each, beside its owner

- A setup's routing map is a `data` page `<setup>/routing` (`setups/<name>/routing.md`), its `format` `routing-map@1`; a device's profile is `<device>/profile`, its `format` `device-profile@1` (`src/core/checks/kept.ts`).
- The pages describe the setup and the device; Checks is the tool that writes them; neither lives in Checks or under a folder of its own.
- One page per owner, replaced by each capture, its body kept as the person left it; the history is the library's Undo and its sync, not pages of dates.
- `setup` and `device` are links to the owner, which `linksOf` counts as edges, so a rename carries them and the owner's page lists them.

### 2. Its keys

- Both: `captured` (an ISO time), `heard-by` (the links of the input devices whose taps heard it: no page names this computer), `taps` (each `device` a link, its `track`, and its `jack` and `strip` where known).
- A tap is named by its device's link and its track wherever it is used, so a rename carries it.
- The map: `heard` (each `source` a link, `on` its taps), `strips` (`strip`, `tap`, `sources`, and `via` and `shared` where so), `sends` (`send`, `from`, `returns`, `self`, and `point` where heard), `silent` (links).
- The profile: `as`, `roles`, `identity`, `midi-channels` (not `channels`, which the library reads as a recording's count wherever it is), `heardOn`, `sound` (`peak`, `bands`), `through` (`gainDb`, `latencyMs`), `latencyMs`, `programs`, `ccs` (`tried`, `effective` each `cc`, `peak`, `bands`), `answers`.
- Silence is written `null`: the format's YAML subset has no infinity.
- A reader keeps keys it doesn't read (005), so these pages are not a new version of the format; they are read loosely, a key not as written taken as absent.

### 3. What a capture changes, shown before it is kept

- `Check.pending` says, row by row, what a capture would change from what is kept (`routingDifferences`, `profileDifferences`, the clock's leader): the probe's heard taps, strips, sends and silences; the profile's identity, roles, channels, levels and latencies; the routes it adds; a new setup where there is none.
- Checks shows it under the chosen row in Capture, and the device probe's page under what it found, as the sample editor shows a recipe's changes: what it was struck through, an arrow, what it becomes.
- That table is the ui layer's `Delta` (`src/ui/Delta.svelte`), lifted from the sample editor, which now draws it too.
- A capture is one change: the map's page and the routes added to the setup's page (or a new setup and its map) written together, one Undo.

### 4. What the browser kept before

- A capture kept in this browser before is still read where there is no page, said to be in this browser, and can be forgotten.
- Its Capture reads **Keep as a page**, which writes it as one; the browser's copy goes once the page is written.

## Why

- With the owner because a setup's routing and a device's profile are facts about them, read where they are, synced and linked as they are.
- One page replaced keeps the folder small and the page readable; dates of old captures are what Undo and the sync's history are for.
- Shown before kept because a probe can mishear (099 §5), and a capture overwrites what a verify compares against.

## Consequences

- A setup's or a device's page has a page beside it the person may open, edit around (its body) or take away as any page.
- An agent reads a setup's routing and a device's profile from the library, with no tool of its own for them.
- A capture's sound (#145) will be a third page beside its voice, in the same shape.
