# 056 · The L6max set from here, asked first where unheard; its settings kept as preset pages and sent; its scenes recalled

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "warn when sending to a unheard channel, like x/y knobs on the ep133. enable saving presets (as snapshots?) of a full or partial configuration and applying/sending them. check if we can access the 4 on-device presets somehow. create a tracking issue for things to verify / try on hardware."; and "discuss the name preset, 'scene' may be better. discuss how it relates to 'mode'").

Amended by [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md) (2026-12-07): the mixer's controls and scenes are parameters, done at once by default; an unheard control is no longer asked about, its preset's toast saying Undo can't set it back.

## Context

Decision 055 followed the L6max's mixer from the CCs it sends and sent it nothing, since nothing reads what a CC would overwrite.
The owner asks that a control be set from here all the same, with a warning where its value was never heard, as the EP-133's X and Y are asked first (decision 022).
Its four scenes A–D can be recalled by Program Change, documented, but not read: Zoom documents no request, L6 Editor's dump holds its settings and not its scenes, a scene request was seen in captures with its reply's format unknown, and the manual names no scene file on the card [read: Zoom's L6max manual and chart; philmillman/zoom-l6-companion `docs/PROTOCOL.md` @ d97fb14, `SceneInfoRequest F0 52 00 00 67 01 F7`, "format unknown", on the editor's port].

## Decision

### 1. A control set here, asked first when unheard

- A control moved on the device's page sends its control change on the control port and the channel set; a control heard before is sent at once, since what it was is known.
- A control never heard is held while the page asks, as the EP-133's X and Y are: Send, Send and don't ask again (this browser), or Don't send; once said yes, the device isn't asked about again this visit.
- What is sent is known as sent: the strips show it.

### 2. A preset is a processor page

- What is heard, of the strips and the effect chosen, is kept as a page: `kind: processor`, `stream: audio`, `engine: livetrak-l6max`, `source` the device, its values in `parameters` by control id (`level-1: 100`), only those heard and chosen, so a preset is full or partial by what it holds ([format.md](../format.md)).
- `parameters` was an event processor's; an audio processor's now too, its engine reading it; no key or kind is new, so the format stays version 4.
- A preset's page shows its values on the strips and sends them to an L6max plugged in, in the map's order: asked first when any control it sets was never heard there, then told with an Undo that sends back the controls heard before.

### 3. Its scenes recalled, not read

- Scenes A–C are recalled by Program Change 0–2 on the device's page, always asked, since the mixer's settings are lost unless saved to a scene on it; an Undo sends back what was heard.
- D is not offered: the chart gives 0–2 for A–D, and a third party's 3 is not Zoom's (cell-universe#60).
- A scene's contents can't be read: after a recall every control is unknown until heard.

### 4. What is left to try is tracked

- cell-universe#60 lists what has only run against fakes or rests on a document, for every driver, and what the L6max exposes and isn't used yet: its pads by notes, MIDI clock and Song Position received, MIDI OUT Thru, 14-channel takes, the card in file transfer mode.

## A preset, a scene, a mode, a snapshot

- **A mode** (decisions 053 and 055) is how a jack is used, a setup's statement of how it is cabled and set: it changes what flows where, not how it sounds.
- **A preset** here is a processor's or an instrument's settings as a page of the library, sent to a device: what a Circuit Tracks patch is to a synth (decision 045), the mixer's to the L6max.
- **A scene** is the L6max's word for one of its four on-device slots of mixer settings; the Circuit Tracks' and the EP-133's scenes are their sequencers' (patterns played together), so the word means two things in this family and goes to the hub's glossary before a page carries it (the charter's rule 11).
- **A snapshot** (decision 013) is what a device held when read; the L6max can't be read, so a preset of it is what was heard, not a snapshot.
- They overlap where a setting changes the flow: the L6max's USB 1/2 and 3/4 (taking channels 7 and 8 from the computer) and MONO x2 are in its scenes and its presets and change what passes: USB 1/2 and 3/4 are modes of the channels they take (a setup names them), not yet set from what is heard or sent.

## Left for the owner

- **The name**: "preset" (recommended: a page of settings sent to a device, kept apart from the device's own slots), or "scene" (Zoom's word, but the sequencers' in the Circuit Tracks and the EP-133).
- **A setup naming a preset per device** (what a device loads for a setup, an open question since cell-universe#6).
- **USB 1/2 and 3/4 heard or sent** choosing that mode in the setup: how a device's state and a setup's modes meet, cell-universe#62.

## Why

- **Asked, not refused**: the owner chose to send with a warning; a control heard has a way back, one unheard doesn't, and the question says so.
- **A processor page**: the mixer is an audio processor (cell-universe#7), its settings its parameters, as an event processor's are; a page of the library like any other, readable and copied.
- **Scenes recalled only by number**: what Zoom documents is the Program Change; D waits for the unit to say which.
