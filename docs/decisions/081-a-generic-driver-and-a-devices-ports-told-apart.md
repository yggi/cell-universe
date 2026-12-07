# 081 · A generic driver, and a device's ports told apart

**Date:** 2026-12-07 · **Status:** proposed · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [013](013-devices.md), [020](020-live-control.md), [027](027-the-wire-logged-traced-and-named.md), [046](046-the-soundcard-and-audio-ports.md), [054](054-the-livetrak-mixer.md), [068](068-where-notes-are-heard-by-device.md) and [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md); its hardware round is cell-universe#60

## Context

At the first hardware round (cell-universe#60) the owner's L6max wasn't found on Chrome for Android: Android names every port of a device by its product, so its three ports were all `L6max`, none of the names Zoom's manual gives for macOS and Windows.
A pattern's `nth` and `alike` fixed that (PR #96), and the owner saw a fader followed on its page.
The owner then asked: "generalize the mechanisms for multiple ports and names / identification across os and browser for a device", and "start to work on a foundational generic driver, providing core functions for a yet-unhandled device, we can use the nts1 as example before we develop a specific driver for it. this should also align well as foundation for the firmware stack approach of 86."
The NTS-1 digital kit mkII sat among "Other MIDI ports", with nothing to offer it.

## Decision

1. **A port pattern says which system names it so** (`system`: macOS, Windows, Linux, Android, iOS) and, where a system names a device's ports alike, **which of how many** it is (`nth` counted from 0 in the browser's order, inputs and outputs apart; `alike` how many share the name). A device page says which pattern found it.
2. **A device's other ports are its `siblings`**, each a role and a line (`jacks`, `editor`; the Circuit Tracks' DAW, DIN and bootloader ports), claimed with the first device its driver finds and never spoken to: none is offered as a device of its own or listed as a stranger.
3. **The generic driver (`midi-device`) claims any MIDI port no other driver does** and no known driver's name or sibling fits (two `L6max` ports would be a guess at which is which), Linux's `Midi Through` excepted; its page is named for its port.
4. **Its features are the root firmware line, `midi@1.0`** (decision 077): what MIDI 1.0 itself lets any device be asked and played.
   - **identity:** on Read, and only then, the Universal Device Inquiry (`F0 7E 7F 06 01 F7`), its reply's maker named from a short table of SysEx ids, else said in bytes; no reply in a second said so. It asks and changes nothing; decision 013's rule that the inquiry is sent only to a device whose driver has seen it answered stands for every automatic request (no probe sends it), and the person's press is what lets it reach a device nobody has seen answer.
   - **notes:** a keyboard on one channel set on its page (1 until set) and a pitched voice there, so a score, an audition or a performance plays it (decisions 020 and 068).
   - **listened:** what it sends heard in the MIDI log, its controls learned there (decision 027).
5. **Decision 077's fold is in core** (`src/core/devices/firmware.ts`): `Hardware`, `Feature`, `Firmware` and `foldFirmware(hardware, release) → Driver`, a delta adding, removing or replacing features by id, a delta naming what its base lacks refused. The generic driver is the generic hardware on `midi@1.0`.
6. **The NTS-1 mkII is its hardware on Korg's stock line**, based on `midi@1.0` and read so far as nothing more (`korg-nts-1-mk2@unread`, one planned feature), found by the name the owner's tablet gave it. Its own driver grows by deltas on that line as Korg's MIDI implementation is read; its page keeps its driver id throughout.
7. **Ports of one name found by one driver are one device** (Android names each of a device's ports by it): the first speaks for it, the rest are its own (`more`), so no list holds two devices of one name. Two of one name once crashed the Devices view and the MIDI tab on the owner's tablet, and the whole app with them (cell-universe#60).
8. **A port is told apart by its id, and called by its label**: its name, numbered in the browser's order where others share it (`L6max #2`). Every message tapped carries both; the state, the log and the clock match a device by the port id it speaks by, never by a name, and a message from a device's other port is logged under that port's label, not as the device's.
9. **A view or the side pane that fails says so** (`<svelte:boundary>` in the shell), its error among the problems, with Try again, and the rest of the app goes on.
10. **Which of its ports of one name a device speaks by is its driver's guess, then the person's**: a pattern names the one seen speaking (the NTS-1's second on Android, where its keys' notes arrived), and the device's card offers a choice, kept in this browser (`device-ports`), since the ports' order is the browser's.
11. **Nothing fails silently**: an error nothing caught, a promise nobody awaited and a view's boundary each raise an error notice and a problem (`src/app/alarms.ts`), the same one once in five seconds; the owner had found two crashes with nothing in the log.
12. **A device has one face in two sizes**, as decision 072's pages have: a card (whether it is there, what it is, the port it speaks by and its others as chips, its audio, its firmware, what it can do, when it was read, its facts) on the Devices view and its page, and a pill in a line in the MIDI tab and at home, both read from `src/app/item/device.ts`; a device found and not yet added is the same card with Add.
13. **The shell never scrolls**: it is fixed to the window and only its panes scroll, so the bar stays in view.
14. **A device page shows how it was found** (its system's name, which of how many), its other ports by role, and its firmware chain, assumed until decision 077's step 2 reads or is told what a unit runs.

## Why

- **Ports are hardware**, and every system names them its own way: one place declares them all, each with where it was seen, so a new system is a pattern, not a fix.
- **Siblings end the strangers**: a device's other ports are known as its, so the generic driver never offers a piece of a known device as a device.
- **A device nobody wrote a driver for is still a device**: added, played, heard and asked who it is, and its own driver starts from that as deltas, not from nothing.
- **MIDI 1.0 as the root** makes every driver's fold start in one place, so 077's lines (stock, Circuit Hacks, Felucca) share what any MIDI device can do.

## Consequences

- The Circuit Tracks, the EP-133 and the L6max become hardware on stock lines based on `midi@1.0` (cell-universe#86 step 1's rest), with no change in behaviour.
- The L6max's ports on Android are seen as Windows orders them; whether the NTS-1 plays by its second port, what its first is for, its inquiry reply and its channel are to be seen (cell-universe#60).
- _Firmware line_, _delta_, _feature_ and _hardware_ in decision 077's sense, and _sibling_ ports, go to the hub's glossary.
