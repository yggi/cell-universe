# cell-universe

[![ci](https://github.com/yggi/cell-universe/actions/workflows/ci.yml/badge.svg)](https://github.com/yggi/cell-universe/actions/workflows/ci.yml)
[![nightly e2e](https://github.com/yggi/cell-universe/actions/workflows/nightly.yml/badge.svg)](https://github.com/yggi/cell-universe/actions/workflows/nightly.yml)
[![pages](https://github.com/yggi/cell-universe/actions/workflows/pages.yml/badge.svg)](https://yggi.github.io/cell-universe/)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)
[![runs in: Chromium](https://img.shields.io/badge/runs%20in-Chromium-4285F4.svg)](https://yggi.github.io/cell-universe/)
[![status: phase 0](https://img.shields.io/badge/status-phase%200-orange.svg)](docs/roadmap.md)

**One place for everything in your electronic music setup**: your samples, scores, synth patches, effects, instruments and the devices they live on, kept together instead of scattered across a dozen vendor apps, USB sticks and folders called `samples_final_2`.

cell-universe is free, open source and runs in your browser. Nothing is uploaded anywhere: your library lives on your computer, as plain files you can read without the app.

**Try it:** [yggi.github.io/cell-universe](https://yggi.github.io/cell-universe/) (Chrome, Edge or another Chromium browser, on a desktop or tablet; it works offline after the first visit). Click _Add the seed_ to get a small library of sounds, scores and instruments to play with.

## What you can do with it

### Keep a library of sounds

- **Import samples** from WAV files, or **record** them from any audio input, with a gain meter, a trigger level and takes kept as they end, like on a hardware sampler.
- **Edit** a sample without destroying it: trim, fade, normalise, reverse, chop into slices, add an effect; keep the edit as a recipe or bounce it to a new file at the rate and depth a device wants.
- **Find** sounds by what they sound like: each recording is measured and placed on an **atlas** by length and tone, and tags are suggested from what it hears (a kick, a pad, a bright lead), each with its reason.
- Group sounds into **crates**, lay them out on a device's pads, or see a set of pieces as an album.

### Play scores and instruments

- Keep **MIDI files as scores**, see them as a piano roll, and play them from any point on any instrument you have: a synth on MIDI, a drum machine's pads, or an instrument that runs right in the browser.
- **Perform** a score: give each part a voice, transpose, loop, turn knobs as it plays, and record what you did as a take.
- Use **arpeggiators and step sequencers** on what you play or on a score, in the browser or patched between devices.
- Render an instrument into **samples**, note by note, for a device that cannot play it itself.

### Manage your devices

- Plug in a device and it is **recognised** and gets its own page: what it is, the firmware it runs, its manual, what is on it and what it can do.
- **Read** what a device holds (samples, patches, programs) into the library as a backup you can compare later.
- **Control** it from its page: play its keys or pads, turn its knobs, load a patch, keep its current settings as a preset and recall them.
- Know about **firmware updates** for it, and keep the release and its notes in the library.

Devices with a driver so far: **Novation Circuit Tracks**, **Teenage Engineering EP-133 K.O. II**, **Korg NTS-1 mk2**, **Zoom LiveTrak L6max** and the **Zoom MultiStomp** pedals. Any other MIDI device or audio interface is still found and added, with what can be learnt from it by asking and listening. Next in line: the M-VAVE FM-1 and the flow3r badge.

A device is only ever written to the way its maker documents or its maker's own tool does it, only when there is a known way back, and only after a backup of what is overwritten. Writing to firmware is not done at all yet.

### Describe and check your setup

- Draw your **setup**: which device is cabled to which, audio and MIDI, and who leads the **clock**.
- **Check** it: the app plays a note through each route and listens for it on your audio interface, tells you which cable is missing or which channel is silent, and can **probe** a mixer's routing or an unknown synth's MIDI channels and controllers for you.
- **Soundcheck** an instrument: how loud it arrives and how in tune it is.
- Patch MIDI between devices, map a controller's knobs to any instrument's parameters, and recall a whole setup's presets in one go.

### Cells: instruments written as text

Some instruments, effects and sequencers in the library are written in [cells](https://github.com/yggi/cells), a small language for describing synths, drum kits, effects and arpeggiators as text, which the browser then plays. You don't need to know it: the seed comes with a kit, basses, pads, leads and keys made in cells, and they play like any other instrument. If you do want to look inside, each one is a page you can read and edit, and turning a knob in the app turns a value in it.

### Work with an AI agent

An agent like Claude can work the app with you through a local bridge (MCP): search and tag the library, play a device, record and measure takes, check a setup. Every change it makes is listed and can be undone.

## Your files stay yours

The library is a **folder of Markdown pages with their files beside them** (a WAV, a MIDI file, a patch), each page a few lines of readable metadata. It lives in your browser's private storage and can be mirrored to a folder on your disk or synced with a [SilverBullet](https://silverbullet.md) space, so you can browse, back up or version it with anything you like.

## Status

Early: **phase 0** of the [roadmap](docs/roadmap.md). The library, the sample tools, scores, cells instruments and setups work in the browser today. The device drivers are written from their makers' documents and tested against models of the devices; running them on the hardware itself is still ahead ([#60](https://github.com/yggi/cell-universe/issues/60)), so treat what they read and send as experimental. Expect rough edges and things that change.

## For developers

```bash
npm install
npm run dev      # the app
npm run verify   # types, format and tests: the gate before every push
```

To keep one library for all your devices on a server of your own (a NixOS module, or an image for Docker), see [docs/server.md](docs/server.md).

Start with [docs/MEMORY.md](docs/MEMORY.md) (the model and every decision in one line each) and [docs/shape.md](docs/shape.md) (the architecture). [AGENTS.md](AGENTS.md) holds the rules for humans and agents working here.

cell-universe is one of the music projects around [yggi/music-commons](https://github.com/yggi/music-commons), and a frontend of [cells](https://github.com/yggi/cells), [webmidi](https://github.com/yggi/webmidi) and [ep133-sysex](https://github.com/yggi/ep133-sysex). The name follows [Cell studio](https://github.com/yggi/cell-studio) and _musica universalis_: it is meant for all devices and all formats.

## Licence

MIT.
