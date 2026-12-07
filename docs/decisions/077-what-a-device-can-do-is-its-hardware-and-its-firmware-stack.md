# 077 · What a device can do is its hardware and the stack of firmware it runs

**Date:** 2026-12-07 · **Status:** accepted (the owner, 2026-12-07: "accepted, go ahead", the device page's `firmware:` key with it) · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [007](007-drivers-engines-transports.md), [013](013-devices.md), [040](040-repositories.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md) and [074](074-a-devices-state-is-its-parameters-with-provenance.md); its work is on cell-universe#81 and #86

## Context

The owner, 2026-12-07: "the circuit tracks actually runs the circuit hacks firmware, which provides much more functionality than the stock firmware. different vendor firmware can already expose different functionality, so we should build the device capabilities from a stack of deltas (v1 brings features a,b,c, v2 removes c and adds d, device runs v2, so it has a,b,d)", and "a good architecture for exploding community-driven environments like for the m-vave FM1 (e.g. hardware + felucca + xox)".

A driver today is one device model with one fixed set of everything: its ports, jacks, capabilities, remote control, controls, parameters, voices, impacts and samples (`Driver`, `src/core/devices/driver.ts`).
That holds while a device runs its vendor's firmware at one version. It doesn't hold for these:

- **Novation's own releases** changed the Circuit Tracks: 1.1 tripled the sample time, and 1.2 saved mute states in scenes [read: novationmusic.com, "Circuit Tracks 1.2 Firmware update"; synthtopia.com, 2021-04-23].
- **Circuit Hacks** (Ghillermo/CIRCUIT-HACKS-RC, read at a79a2df on #5) replaces the firmware with one of many more features: control modes, shortcuts and DSP changes [read: gearnews.com, "third-party hacks"; its features not yet read from its repository].
- **The M-VAVE FM-1** is a whole ecosystem on one piece of hardware [read: synthanatomy.com and newreleases.io, 2026-10; the repositories themselves not yet read]:
  - M-VAVE's closed firmware, at V15.
  - **FM-1 Open**, M-VAVE's open branch (GPLv3 with an SDK exception, the engine a binary SDK), with versions of its own.
  - **Felucca**, five engines, its hardware layer split out at 1.7.0 as `felucca-bsp`, its package `felucca-1.7.0.fwsc`.
  - **Hortator** and **MYCELIUM**, built on Felucca.
  - **X0X**, a groovebox.
  - Adafruit's flasher counts nearly 200 firmwares.

  Going back to V15 from Felucca can erase its saved data.

## Decision

1. **A device is its hardware plus the firmware it runs.**
   - **Hardware** is what doesn't change with firmware: its ports' and audio labels' patterns, its identity, its jacks and its recovery (the bootloader, the vendor's restore).
   - **Everything else is a feature**, which a firmware brings: a capability, a protocol (a read, a sample store), a remote control or face, controls, parameters (decision 074), voices, impacts, jack modes and `through`.
2. **A firmware is a delta on a base**: `{ id, line, version, base?, adds, removes, replaces }`, with features named by id.
   - Lines branch from one another. Novation's `stock` line runs 1.0 → 1.1 → 1.2. Circuit Hacks is a line based on a stock release. Felucca is a line based on FM-1 Open's hardware layer, and Hortator a line based on Felucca.
   - What a device has is its base chain folded from the root to the release it runs. For example, v1 adds a, b and c; v2 removes c and adds d; a device on v2 has a, b and d. The driver the app sees is that fold, computed in core.
3. **What a unit runs, and how that is known**, uses decision 074's provenance:
   - **read**, where the firmware says so by a documented or recorded request: the universal identity reply's version bytes, the EP-133's `GREET`, a community firmware's own reply;
   - **said**, by the person on the device page;
   - **assumed**: the vendor's latest stock release known, else the first.

   Unlike ephemeral state, which firmware a unit runs is a lasting fact about it. It is kept on its device page as `firmware: <line>@<version>`, said or as last read. That is a format addition passed by where not known, approved with this record; `docs/format.md` gains it with the pull request that reads it (#86 step 2).

4. **Code is the vocabulary; a firmware is data where it can be.**
   - Features that need code stay in drivers as named implementations: a SysEx protocol, a face's drawing, a sample store's transfers.
   - A firmware's delta is data that composes them. Where a feature is declarative (a CC or NRPN map, parameters, voices, impacts, documents, jack modes), the delta carries it whole.
   - So a community firmware whose difference is its MIDI map is a **firmware page** (`kind: data`, `format: firmware`, its `for:` hardware, `base:`, `line:`, `version:`, features in its frontmatter). It can live in the library or arrive from a repository (decision 040), a universe shared included, with no change to the app's code.
   - A firmware needing new code is a feature first written in a driver and named from its page.
5. **Firmware files and their releases are items** (cell-universe#81):
   - Each package is a `data` page with its file attached, hashed, with `source` its release's URL, related to its firmware page and to the units running it.
   - Release notes are kept beside each package.
   - An update is checked by comparing the release a unit runs with the latest its line's source announces.
6. **Flashing is transformative** (decision 073) and follows decision 004.
   - It happens in the app only by a route a firmware's maker documents or opens (FM-1 Open's web workbench and Adafruit's flasher are GPL, so either may be lifted as their licences allow), or by a recorded vendor tool replayed.
   - The route is gated by what this computer offers (WebUSB, Web Serial, SysEx; cell-universe#80's local driver says).
   - There is always a recovery story, and always a snapshot of what the flash erases first: Felucca's projects and voice bank before V15.
   - Otherwise the vendor's tool is linked. The person is always asked, and an agent is refused by default.

## Why

- **One fold, no special cases**: stock updates, a vendor's open branch and a community's fork are all lines of deltas. Circuit Hacks is a line based on a stock release, not a second driver. The FM-1's dozen environments are lines on one piece of hardware, not a dozen drivers.
- **Data scales with the community; code scales with us**: most firmware differences an app sees are maps and parameters. Making those pages lets a firmware be described by whoever runs it, kept and shared like any other page, and read without a release of cell-universe.
- **Provenance keeps it honest**: a feature shown on a unit says whether its firmware was read, said or assumed. A capability that rests on an assumed firmware is offered as such, and nothing is sent on a guess (decision 004).

## Consequences

- **Each driver splits into hardware and a stock line:** `Driver` becomes the fold's output. The three drivers with hardware (Circuit Tracks, EP-133, L6max) are rewritten as a hardware and a stock line of one release, with no change in behaviour. Their releases' deltas are then added as they are read.
- **Built (cell-universe#86 steps 1 and 2):**
  - The Circuit Tracks, the EP-133 and the L6 and L6max are hardware on stock lines based on `midi@1.0` (decision 081): `novation-circuit-tracks@1.2`, the latest Novation announced; `te-ep-133@unread` and `zoom-livetrak-<model>@unread`, any version.
  - Each takes from MIDI 1.0 only what its maker documents: Novation and Zoom document no identity reply, so their lines remove `identity`; the L6s are played no notes, so theirs remove `notes`; the Circuit Tracks' and the EP-133's remote controls replace `notes`.
  - What they did is unchanged, but for MIDI 1.0's "heard in the MIDI log" now among their capabilities, and the remote control's row first.
  - A feature may give the driver nothing to show (its clock, its parameters), and the fold gathers parameters from every feature.
  - What a unit runs is read (the EP-133's `GREET` `os_version`, as ep133-sysex parses it), said on its page (Say…), or assumed, and shown so; a read writes it to the page as `firmware:` with an Undo.
  - A release its driver doesn't know is shown as taken for its own, so it is offered nothing more (`firmwareKnown`); folding a page's own release waits for a line with more than one.
  - Still to do: the words for the hub's glossary; Circuit Hacks as a line (step 3); firmware pages (step 4); the FM-1 (step 5).
- **Circuit Hacks becomes a line:** its features are read from its repository at a commit first, before anything is sent that only it answers.
- **The FM-1 comes after:** its hardware and M-VAVE's V15 are first a planned driver (it is in `planned.ts`). Then FM-1 Open, Felucca and X0X follow as lines, each read from its own repository.
- **New words** go to the hub's glossary before files carry them: _firmware line_, _delta_ and _feature_ (this sense; cells and webmidi use _feature_ loosely), and _hardware_ as the driver's half.
