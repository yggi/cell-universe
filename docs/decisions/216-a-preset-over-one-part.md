# 216 · A preset over one part of a device: a voice patch

**Date:** 2026-12-31 · **Status:** proposed · Builds on [145](145-a-devices-knobs-kept-as-a-preset-and-no-page-takes-anothers-place.md), [210](210-layer-pages-values-by-address.md) and [212](212-a-device-page-is-a-layer-over-its-driver.md)

## Context

A device preset is a layer over a whole device (decision 210, point 4): its addresses are the device's parameters.
A voice patch belongs to no one part: fifth keeps a track's sound, a SAM2695 instrument, a cells instrument or the chip, as a file of its own (`/patches/<for>/<name>.json`, yggi/microcell `brain/patch.h`) and loads it on whichever track the owner picks.
The owner asked for one format shared with universe or a lossless translation, and for SAM patches as layers here (2026-12-31, [plan](https://claude.ai/artifact/MqCz6FCcKjcT17EAww9Ztj)); he chose that fifth keep its JSON.

## Decision

1. **A voice patch is a layer tagged `preset`, `voice-patch` and what it is for** (`sam2695`, `sam2695-drums`, `external`, `cells`, `chip`), titled by the patch's name.
2. **Its addresses name the part as `track.`**: `'[[devices/fifth]].track.cutoff': 44`. It is laid on one part by putting that part where `track` stands (`onPart`, `t3.cutoff`), the part the owner loads it on.
3. **A cells patch names its instrument** beside `set` (`instrument: electric_piano`), since a device's slots are filled anew; its knobs go by place, `track.k1` to `track.k8`, the part's knob controls.
4. **fifth's file and the layer are one translation each way, nothing lost**: the file written from the layer is the file it was read from, byte for byte (`src/core/format/voice-patch.ts`), held to `fixtures/microcell/patches.txt`, which microcell's `test_set` holds too.
5. **`givenBy` doesn't read it as a device's preset**: its tag is not `device-preset`, and `track.` is no parameter of the device.

## Alternatives

- **Markdown layer pages on fifth's card**: one format, but a parser of the YAML subset on the device; the owner chose JSON (2026-12-31).
- **Its addresses at a part, `t3.`**: a patch kept from track 3 would read as track 3's; loaded on another, every address rewritten by hand.
- **Knobs by the instrument's names** (`k.brightness`): a lookup in the instrument at every load; by place they are the part's controls, and the instrument named beside says what each turns.

## Consequences

- A patch from fifth's card can be kept in the library, shared and sent back as any other preset; reading and writing the card is a follow-up, as is a page that lists them.
- A change to fifth's patch format changes the fixture in both repositories at once.
