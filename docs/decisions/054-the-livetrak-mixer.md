# 054 · The Zoom LiveTrak L6 and L6max: a mixer found, its jacks drawn, nothing sent; a route of a clock, an unknown route passed by

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "yes, readers skip unknown route and clock. go ahead with the mixer device, discuss any gaps or decisions"; the device asked for in cell-universe#7, first named "zoom livetrak l6 max", the issue's title the L6).

## Context

Decision 053 left two things for the owner: a route of a signal other than MIDI and audio, and a jack's mode chosen in a setup; the owner chose readers that pass an unknown route by, and a clock's routes.
Zoom's operation manuals for the L6 and the L6max are the only MIDI documentation Zoom publishes: an implementation chart, the three USB MIDI ports' names, the parameters that may be mapped to Control Change in ZOOM L6 Editor, and no CC numbers, no SysEx and no request the mixer answers [read in docs: zoomcorp.com/manuals/l6-en and l6max-en, and both models' support pages, 2026-12-06].

## Decision

### 1. A route may carry a clock, and a route a reader doesn't know is passed by

- `signal` is `audio`, `midi` or `clock` ([format.md](../format.md)); a route of any other signal is left out of the page as read, with no problem, so a later version's routes don't stop a setup reading; the format stays version 4.
- A clock's route is drawn and routed between sync jacks (the Circuit Tracks' Sync out to the EP-133's Sync in) and checked by the person's word alone.

### 2. Two drivers, one model of the mixer

- `zoom-livetrak-l6` and `zoom-livetrak-l6max` (`src/core/devices/livetrak/`), written once from what differs: six channels or eight, the L6max's SUB OUT, 12 USB channels to the computer or 14 or a stereo mix, scenes A–C or A–D.
- Found by the Mixer Control Port alone (`L6max Mixer Control Port` on macOS, `MIDIIN2/MIDIOUT2 (ZOOM L6max)` on Windows): the MIDI I/O port is its jacks' interface, an anchor of its USB jack, and the third port is ZOOM L6 Editor's, which "Do not use"; Windows' `MIDIIN2 (…)` and `MIDIOUT2 (…)` now pair as one device, `ZOOM L6max (2)`; on Android, which names all three `L6max`, the second of them (a port pattern's `nth`, cell-universe#60).
- Its USB audio claimed by `ZOOM L6` or `ZOOM L6max` before the soundcard, as macOS names it; other systems' labels not stated.

### 3. Its jacks and what passes them

- Each channel's input, the two AUX SENDs, MASTER, MONITOR, the L6max's SUB OUT, MIDI IN and OUT on 3.5 mm TRS, the microSD card, and the USB port's modes: an audio interface (the L6max's multitrack or stereo mix) or file transfer, a card reader.
- MIDI OUT has two modes, Out and Thru, and passes MIDI IN through only in Thru.
- Every channel passes to every bus and to the computer; the computer's audio reaches the buses only while USB 1/2 or 3/4 takes channel 5 or 6 (the L6max's 7 or 8), a mode of that channel's jack (`usb-1-2`, `usb-3-4`), the jack out of the graph meanwhile.

### 4. Nothing is sent to it

- No read, no probe, no note, no remote control: Zoom documents no request the mixer answers, so a setup checks its MIDI by the person's word, and its audio by listening at its USB.
- Faders, mutes, pans, EQ and sends as a panel wait for the person's CC mapping, learned on its page (decision 027), since Zoom publishes no defaults.
- A scene recalled by Program Change replaces settings nothing here can read back first, so it waits for the owner (decision 022: asked first before a loss).

### 5. Left for the owner

- **A jack's mode in a setup** (`modes` on a setup's page, each jack's chosen mode by its device): the L6max's USB in stereo mix or file transfer, its MIDI OUT in Thru; recommended as an optional key a reader passes by, as `places` is (the owner said yes: decision 055).
- **Which model is the owner's**: both are declared; the owner's first words named the L6max (it is: decision 055).
- **A scene recalled**: allowed after asking, though the mixer's unsaved settings are lost and can't be kept first; or not at all.
- **The mixer as a processor** (#7's engine): its state can't be read, so a processor's page of its own waits for a way to read it.

## Why

- **One model, two drivers**: a page names one driver, and each model's ports, channels and jacks differ; written once, they can't drift.
- **The control port alone**: a device page is one device; finding it by each of its ports would add three.
- **Nothing sent**: decision 004 lets a driver write only what its maker documents, and a CC whose number is the person's own is not documented until the person says which.
- **A clock routed, unknown signals passed by**: the owner's choice; a sync cable is cabled as surely as an audio one, and a reader that drops a whole setup for one route it doesn't know loses the rest.
