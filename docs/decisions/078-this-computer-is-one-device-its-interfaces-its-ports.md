# 078 · This computer is one device, its own audio interfaces its ports, reached in one place

**Date:** 2026-12-07 · **Status:** accepted (the owner, 2026-12-07: "how about a local driver, that handles the computer and its interfaces, just like the other devices? this would also help with containing cross-browser and all other local device stuff to one place") · Follows [cell-universe#80](https://github.com/yggi/cell-universe/issues/80); amends [046](046-the-soundcard-and-audio-ports.md), [051](051-the-setup-graph.md) and [053](053-jacks-bundles-and-modes.md)

## Context

The owner, 2026-12-07, of a setup's graph seen on a tablet: "two computers (in and out) and two soundcards, wired together by USB. not false, but confusing and excessive. rule of thumb: 'this computer' should be one device with its own audio interfaces as ports."

A Circuit Tracks and a Scarlett drew five nodes and six wires:

- the computer twice, once a source and once a sink;
- the Scarlett twice the same way;
- a USB wire for each direction of each cable.

The computer's browser APIs (Web MIDI, `enumerateDevices`, `getUserMedia`, `setSinkId`, the microphone's permission) were reached from wherever they were needed, across `src/web/` and `src/app/`.

## Decision

1. **This computer has a driver, `local`** (`LOCAL_DRIVER`, `src/core/devices/local/driver.ts`).
   - Its jacks are the computer's own (`COMPUTER_JACKS`).
   - It has no ports to be found by: it is always here.
   - Its capabilities are what the app does with the computer's audio: plays, records, listens.
2. **An interface only the soundcard claims is the computer's own** (`isOwnInterface`), and a setup folds it into the computer's node (`graphOf`):
   - its jacks become the computer's ports, keyed `<interface page>#<jack>` and labelled with its title;
   - it draws no USB wire of its own;
   - a route to or from it ends at the computer, its wire's `port` naming the interface's page, so a check listens there and a failure names it ("…or Scarlett 2i2 USB's input").
   - A device with a driver of its own (the EP-133, the L6max) stays a node with its USB cable, even where it carries audio.
3. **The graph draws each node once** (since 207 its outputs at its right: `setupGraphOf`, `src/core/setups/setup-graph.ts`).
   - The computer has every row on its left, its USB first, then each interface's jacks.
   - A device has its inputs on its left, and its USB and outputs on its right.
   - A USB cable is one line, however many wires it bundles. It is drawn in the state of its worst wire, with no arrow, and choosing it chooses its wires.
4. **The pages stay as they are.** A route's ends still name the interface's device page and its own jack ids, and the fold is made when it is drawn and checked. An agent's `setup_add_route` given the computer's port writes the interface's page and its jack id. So there is no format change.
5. **The browser's reach to this computer is in `src/web/local/` alone**:
   - `midi.ts`: Web MIDI;
   - `audio.ts`: the audio interfaces listed and watched, an input opened raw, the microphone's permission;
   - `sink.ts`: the output chosen;
   - `listen.ts`: a note played and listened for;
   - `host.ts`: which APIs this browser has.

   `tools/local.test.ts` refuses those APIs anywhere else in `src/`, except `src/app/tap.ts`, which runs on a vendor's page. Core words what the browser offers (`HOST_APIS`, `hostFacts`, `unmet`, `src/core/devices/host.ts`), and the Drivers view shows it under This computer.

## Why

- **One device, as the person sees it**: the Scarlett plugged into the laptop is how the laptop hears; drawing it as a device wired by USB was true of the bus and wrong for the studio. One node and one line per cable halves what the eye has to follow.
- **Folded when drawn, not when written**: a route that names the Scarlett means the same in a library written before this. A second computer's interface, or an interface a driver later claims, unfolds by the same rule with no migration.
- **One place for a browser's differences**: Safari has no Web MIDI, Firefox asks for it differently, and `setSinkId` and WebUSB are not everywhere. Meeting that in one folder, and saying in core what each API is for, lets a capability say why it can't be used here (decision 077's flashing needs WebUSB or Web Serial) instead of failing.

## Consequences

- A setup's wire may carry `port`, and a node `ports`. Code that listens or plays at a wire's end uses `port ?? from` (or `port ?? to`).
- A proposed cable may end at one of the computer's ports. An ask naming an interface answers by that interface's jacks alone, e.g. "card has no MIDI output (its jacks: Inputs, Outputs)".
- A capability says the browser APIs it needs (`Capability.needs`, `HostApi`s); the drivers' list shows each one this browser lacks beside it, never tried.
- The library mirror's folder picker is in `src/web/local/folder.ts`, held by the same test.
