# 167 · This computer is the first device: home of its own interfaces and ports, its pages from its layers

**Date:** 2026-12-13 · **Status:** accepted (the owner, 2026-12-13: "this computer as the first device … implemented as much as possible as a 'regular' device, its pages filled from the declarative layout system"; on the plan: "go ahead, good plan"; on its own page: an optional page, driver local), its first step built · Builds on [046](046-the-soundcard-and-audio-ports.md), [078](078-this-computer-is-one-device-its-interfaces-its-ports.md), [149](149-a-driver-is-hardware-plus-a-stack-of-layers.md), [150](150-this-computers-page.md), [155](155-an-engine-a-device-has-or-this-computer-implements.md) and [158](158-devices-by-presence-a-line-that-opens-into-its-card.md); amends 078 and 150

## Context

This computer had a page (decision 150) but was in neither the tree nor the devices' list: a link in the Devices head reached it.
An audio interface no driver of its own claims (the built-in microphone, a Scarlett) was offered as a new device of the soundcard's, though a setup draws it as one of the computer's ports (decision 078); a MIDI port no device speaks for (Midi Through, a program's virtual port) was a footnote under the devices.
Its sub-pages were chosen by `isHostPage` in fifteen places, its layers giving the driver almost nothing, so they came from the app's `if`, not from what its driver declares.
The owner asked for it to be the first device, a regular one as far as it can be, and the home of its orphan interfaces, the devices it hosts, its engines, the library's storage and the MIDI patchbay.

## Decision

1. **It is the first device**: the first row under Devices in the tree, its tiers under it as any device's, and the first of Known on the devices view, always here (`devices.online` is true of a driver that is `host`). Its line says what the browser says it is (its browser and platform) and what it does now (`glance` `host`: the clock it leads, where it plays, its interfaces counted).
2. **Its own interfaces are under it, never devices**: an interface the soundcard alone claims is listed on its Edit › Audio as **Its interfaces** (`HostInterfaces`), here or not, each kept as a page where a route needs one ("Keep a page"), that page a row under its Edit › Audio in the tree; never offered as New nor listed under Known or Offline. A setup still names the interface's page and folds it into the computer (078 unchanged).
3. **Its own MIDI ports are under it**: the ports no device found speaks for, on its Edit › MIDI as **Its own ports** (`devices.ownPorts`).
4. **Its pages from its layers** (to come, one step each): every sub-page keyed on a fact a layer gives, which any driver may give, in place of `isHostPage`:

| Layer                      | Its fact                                       | Its page                                                     | Also fits                       |
| -------------------------- | ---------------------------------------------- | ------------------------------------------------------------ | ------------------------------- |
| `interfaces`               | it holds the audio interfaces no driver claims | Edit › Audio › Interfaces                                    | —                               |
| `ports` (new)              | it holds the MIDI ports no device speaks for   | Edit › MIDI › Ports                                          | —                               |
| `output`, `output-routing` | its output, who chooses it                     | Edit › Audio › Output                                        | a device with a chosen main out |
| `clock`                    | it leads a run                                 | one Sequence block, Start · stop where it has no sequences   | every sequencer (163)           |
| `keys` (new)               | a `keys` tool                                  | Use › Keys                                                   | a controller with keys          |
| `takes` → `recorder`       | `recorder.onto: 'library'` (150's gap 3)       | Use › Record                                                 | 142's recorders                 |
| `engine:*`                 | the engines it implements                      | Manage › Engines, what they bring                            | an engine a device holds        |
| `patchbay` (new)           | it routes MIDI between any ports               | Edit › MIDI › Patchbay (webmidi's matrix)                    | a MIDI router                   |
| `library` (new)            | where its files are kept                       | Manage › Library: home, mirror or SilverBullet, repositories | a sampler's memory (148)        |

5. **Its own page, optional** (150's gap 1): a device page of driver `local` kept from its General is its page wherever it is, shared by every machine the library is on (notes, roles said, tags), a setup still saying `computer` (`isHost`, `endTitle`); with none, the app draws one (`HOST_PAGE`). Format 7 kept: a device page of a known driver.

## What stays its own

1. Always here: found by no port, never New nor Offline, first in every list, never "not mine".
2. `computer` in a setup's routes, clock and patch, resolved by `isHost` and `endTitle`.
3. What is this machine's is kept in this browser, never the library: its output, permissions, the inputs allowed, the takes recording.
4. Its interfaces folded into its node in a setup's graph and checks (078's `isOwnInterface`).
5. Its transport is the browser (`src/web/local/`): no identity, no Read, no snapshots, no firmware, no probe; decision 004 guards nothing here.
6. It renders its engines (an implementation, 155) where a device holds one.
7. The library's storage is the app's own: nothing to delete or forget.
8. The right pane's Audio, MIDI and System tabs stay its glances, each linking to its sub-page (150 §1).

## Consequences

- Built first: 1, 2 and 3; the e2e that kept the Scarlett from the devices' view keep it from the computer's Edit › Audio (`tools/home`, `setups`, `soundcheck`, `device-probe`, `mcp/setups-e2e`); `tools/clock` finds it first of Known, `tools/generic` no port left among its own.
- Built second, `isHostPage` gone: its layers give `unclaimed` (its interfaces and ports), `output`, `clock.leads`, a `recorder` into the library (`RECORDS_INTO_LIBRARY`, `Recorder.tracks` optional) and the `keys` tool (a block viewing it); each sub-page's `when` reads those facts, History a driver's `read` or a kept snapshot, the probe a device found on a port (`foundByPorts`), the play widget over the Overview none where keys stand alone, the computer's voices where it renders here (`rendersHere`); Manage › Device one view for every driver, its capabilities each with what this browser lacks, the browser's APIs where the driver is the browser, Delete where the library keeps the page (`isKept`); its roles add an interface (its own interfaces) and a recorder.
- Built third: its `patchbay` layer (`Driver.patchbay`) gives Edit › MIDI › Patchbay, the loaded setup's matrix or, with none, the app's own (`PatchBlock`, as the setup's Routes › Patch); `unclaimed.midi` gives Edit › MIDI › Ports; any driver naming an engine has Manage › Engines (each held or implemented, its voices in the library, what it brings, then what its other layers bring; the Circuit Tracks' Circuit engine held), what Manage › Device brought moved there; its `library` layer (`Driver.library`) gives Manage › Library (`Storage`, the repositories it reads).
- Built fifth, its own page (5): "Keep a page" on its Edit › General writes `devices/this-computer.md` (`HOST_PAGE_PATH`), driver `local`; `hostPage()` reads it at `#/devices/computer`, in the tree and first of Known, else draws `HOST_PAGE`; `devices.pages()` and the devices' lists leave it out (a setup names `computer`, `endOf`); kept, it is renamed, tagged, given properties and roles said like any device's (`isKept`); `format.md` says what a `local` page means.
- The plan, with pictures of the pages before: the project's `computer-device/plan.md`.
