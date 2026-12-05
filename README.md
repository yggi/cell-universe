# cell-universe

A library for every musical device and format you own: samples, synth patches, projects and configurations, kept in one place and moved between devices, instead of walled into each manufacturer's app.

The name follows [Cell studio](https://github.com/yggi/cell-studio) and _musica universalis_: it is directed at all devices and all formats.

**Status: phase 0 under way.** The app is at **https://yggi.github.io/cell-universe/** (Chromium, desktop and tablet; offline after the first visit). It keeps a library of samples, patches, projects and sets, reads Circuit Tracks packs into it and composes and builds new ones; no device is spoken to over MIDI yet. The shape is argued in [docs/shape.md](docs/shape.md), the order of work in [docs/roadmap.md](docs/roadmap.md).

```bash
npm install
npm run verify   # the gate before every push
npm run dev
```

## What it is to become

- **One library** of samples, patches, projects and configurations, local-first, as a PWA in Chromium.
- **Devices** read, backed up and loaded through a driver each, never written unless others already do it safely and the device can be recovered.
- **Patches understood** where a format is known (edited, compared, played in the browser where an engine can be simulated), and kept as opaque files where it isn't.
- **Cells as a first-class format**: synths, arpeggiators, sequencers and euclidean engines written in [cells](https://github.com/yggi/cells) are fragments in the library like any patch, previewed with cells' own renderer and rendered into samples for devices that cannot play them.
- **Desktop first, the tablet as the field surface, the phone in a pinch.**

## First targets

Novation Circuit Tracks and the Teenage Engineering EP-133 K.O. II; then Zoom MultiStomp, Korg NTS-1 mk2, M-VAVE FM-1; then cells-based synths and the flow3r badge ([docs/devices.md](docs/devices.md)).

## The family

One of the music projects around [yggi/music-commons](https://github.com/yggi/music-commons) (its atlas, charter and contracts).
cell-universe is a frontend of [cells](https://github.com/yggi/cells), [webmidi](https://github.com/yggi/webmidi) and [ep133-sysex](https://github.com/yggi/ep133-sysex), each consumed at a tag.

## Licence

MIT.
