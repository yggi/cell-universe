# 161 · microcell firmware is flashed from here

**Date:** 2026-12-13 · **Status:** accepted, built for the microcell family (the owner, 2026-12-13, on the proposal "Firmware delivery for microcell": "Go as proposed", its fifth step: "cell-universe: decision, releases from the index, flash routes, the flow; e2e against the fake") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md) (its sixth point), [113](113-a-lines-releases-kept-and-checked-manuals-read-here.md) and [157](157-microcell-devices-declare-their-controls.md) · cell-universe#180

## Context

Decision 077 made flashing transformative and allowed it only by a route a firmware's maker documents or opens, gated by what this computer offers, with a way back and a snapshot first; until now nothing was written to flash, and decision 113 kept a release's file "never flashed".
yggi/microcell is our own family's firmware, so its maker's documents are ours: its CI builds every device for every board, checks and signs each app (ECDSA P-256 over its SHA-256), records them in a GitHub Release and serves a copy on its Pages, whose origin the hosted app shares (yggi/microcell#7).
Its firmware takes an update over SysEx on its configuration port (40 to 48, yggi/microcell#9): the image streamed into the spare app slot, checked against its hash, the chip, the device's tag and a key it trusts, then booted pending, kept only once the host confirms it and the unit's own checks pass, else rolled back to the release it ran (yggi/microcell#8).
Its flasher page flashes a unit whole over USB serial, the way back that no signature stops (yggi/microcell#10).

## Decision

- **A driver says how its line is updated from here** (`Driver.updates`, `FirmwareUpdates` in `src/core/devices/releases.ts`), as part of its hardware: where its maker publishes releases, the route in words, its maker's full flasher, the keys its releases are signed with, and four steps a driver implements: its offers, a unit's status, an image written, the running release kept. A driver without it is updated by its maker's tool, as before.
- **microcell's releases are read from its Pages** (`microcell/feed.ts`): `firmware/index.json`, then each release's `release.json`, an offer per board of the device; fetched on the person's click alone, `next` (the latest build of `main`, signed with the development key) only where asked.
- **An update goes over the device's own link** (`microcell/update.ts`, lifted from the flasher's `wire.ts`): a window of four chunks sent, the last one's answer awaited, and where one is lost or out of order the unit's status asked, its answer coming after every reply still on its way, and the window sent again from the chunk it expects. Pure, so the same code is run against the model in a test and against Web MIDI in the app.
- **The person is asked every time, and an agent never** (decision 073: transformative): the dialog names the version, the board it is built for, the release that runs now and comes back if the new one fails, and the full flasher. No agent tool installs firmware.
- **Checked and kept before anything is sent** (decision 004): the file fetched, its size and SHA-256 against its release, its signature against a key the driver names (Web Crypto); kept as decision 113's `data` page `firmware/<driver>/<line>/<version>`, its body saying it was installed from here; the device read, so its state is a snapshot. Its settings live in flash an update doesn't write; the release it ran stays in its other slot.
- **After the reboot the unit's own word decides**: its status asked until it answers, the version it came back on compared with the one sent, the release confirmed (45) and its checks waited for, then the device read again, so its page's `firmware:` says what it runs.
- **One board at a time, by the person's choice**: a unit's status names its device and model, not its board, so the offer names its board and the dialog says that another board's pins are not its; the chip is the unit's to refuse.

## Why

- **Dogfooding the route before any vendor's**: our own family has the cheapest hardware to lose and every document; the steps (offers, status, write, keep) are the ones another maker's route would need.
- **Through the link Read uses**: the configuration port is already the one the app speaks to; a second transport would be a second way to get the port wrong.
- **The status as a barrier**: replies come in order, so its answer means every earlier one has come; resending from where the unit stands needs no timers in core.

## Next

1. A full flash over Web Serial in the app (esptool-js), for a unit whose firmware predates updates or whose partition table changes (ChromaField's move to `min_spiffs.csv`); until then its maker's flasher, linked.
2. The board in a unit's hello, so the right build is offered alone.
3. SoundPal Color's builds, once microcell's releases list it.
