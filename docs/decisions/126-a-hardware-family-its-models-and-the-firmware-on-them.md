# 126 · A hardware family, its models, and the firmware on them: the Zoom MultiStomp first

**Date:** 2026-12-09 · **Status:** accepted (the owner, 2026-12-09: "community notes accepted, decision 122 accepted", numbered 122 when it was proposed, then 125; asked as: "I have the original ms70. check online if there is a hidden midi functionality or community mods for it. do the multistomp driver as part of the firmware/driver stack approach: a template/Hardware base, and functionality layered on top. ms series has slightly different input/output configurations, so this is a good example to work it out. propose a hierarchy for this. manual 'add device' is a good extension, we will need it. should go into devices page action bar (replacing the new circuit tracks patch entry, which is only relevant for one device) and the setup page") · Builds on [053](053-jacks-bundles-and-modes.md), [077](077-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md), [081](081-a-generic-driver-and-a-devices-ports-told-apart.md) and [102](102-a-device-has-roles.md); cell-universe#204, #207, #196.

## Context

- Decision 077 splits a driver into its **hardware** (ports, identity, jacks, recovery) and the **firmware lines** it runs, each release a delta on a base, the driver the fold.
- The hardware half is one flat record per model. Where a maker builds several models in one enclosure, the shared part is copied, or written once as a function of a spec: the LiveTrak's `liveTrakHardware(m: LiveTrak)` over `L6` and `L6MAX` (decision 054) is the only such family so far.
- The owner's setup routes the L6max's SUB OUT through an **original MS-70CDR** and back into INPUT 8 (#204, #207). Today the MultiStomp is a planned driver for the whole family (`zoom-ms` in `planned.ts`), with no jacks, and a device page is only written when a device is found on a port.

### What is known of the original MultiStomp

- **Zoom documents no MIDI.** Its USB is for "Firmware update" and bus power. The MS-70CDR has "Standard monaural phone jack x 2" in and out, "Use the MONO jack for a mono connection", and it powers on with a cable in the L input [read: Zoom's MS-70CDR operation manual, zoomcorp.com/media/documents/MS-70CDR_operationManual_English.pdf, specifications and part names, 2026-12-09].
- **The community found MIDI on that USB**, the same on the MS-50G, MS-60B and MS-70CDR, by experiment [read in docs: g200kg/zoom-ms-utility `midimessage.md` (master), "a non-official document"; shooking/ZoomPedalFun wiki "De re MS 70 CDR"; thammer/zoom-explorer README; all 2026-12-09]:
  - **Identity:** the Universal Device Inquiry is answered `F0 7E 00 06 02 52 <model> 00 00 00 <version, 4 ASCII> F7`. Zoom is `52`. The model is `58` for the MS-50G, `5F` for the MS-60B and `61` for the MS-70CDR. The version is ASCII: "1.00" on g200kg's unit, "2.10" on shooking's.
  - **Program change:** `C0 pp`, 0–49 (50 patches).
  - **Tuner:** CC 74, on at 64 and above.
  - **SysEx** `F0 52 00 <model> …`, read and write mixed:
    - current program `33`; editor mode on `50` and off `51`;
    - the edit buffer requested `29`, sent `28`;
    - a parameter `31`;
    - a store `32 01 00 00 pp …`, which forces the edit buffer into a patch;
    - patch count and size `07` (shooking: 50 patches of 122 bytes, where g200kg read 146 at 1.00: **the patch format changed between firmware**).
  - **Slots:** six effect slots on the MS-50G and MS-70CDR, four on the MS-60B.
  - **Port name:** not found in any of them.
  - **Risk:** no MS-70CDR source warns of bricking. zoom-explorer warns that "experiment[ing] blindly with longer messages" can brick a pedal, and its MS+ tables carry a firmware mode and a factory reset among the same commands.
- **Community firmware:** Zoom Firmware Editor (Barsik-Barbosik/Zoom-Firmware-Editor) rewrites Zoom's own Windows updaters to add, remove or swap the effects (`ZDL` files) of the MS-50G, MS-60B and MS-70CDR, flashed with Zoom's updater. Its README warns its technical chapter "may contain some incorrect or false information" [read: its README, 2026-12-09]. Zoom's own 2.x releases added effects to the MS-70CDR, and its support page offers 2.10 [searched: zoomcorp.com support page, 2026-12-09].
- **The MS+ pedals** (MS-50G+, MS-60B+, MS-70CDR+, MS-200D+) are another enclosure, with stereo inputs on the 70CDR+ and a different USB (Type-C). Zoom documents program change by USB MIDI with a receive channel on them [read: the MS-70CDR+ operation manual and the MS-50G+ v1.30 supplement, 2026-12-09].

## Decision

### 1. Three layers: a family, its models, the firmware on a model

```
hardware family   zoom-ms                       what every original MultiStomp shares
  model           zoom-ms-50g  · 58             its jacks, its slots, its manual, its identity byte
  model           zoom-ms-60b  · 5F
  model           zoom-ms-70cdr · 61            2 in, 2 out, L/MONO
hardware family   zoom-ms-plus                  the MS+ enclosure: its own family, not a model of zoom-ms
  model           zoom-ms-70cdr-plus …

firmware lines    midi@1.0                      the root (decision 081)
                   └ zoom-ms-70cdr@1.00 … @2.10   Zoom's stock line, one per model
                        └ zoom-ms-70cdr-zfe@…     a Zoom Firmware Editor build: effects added or removed
```

- **A hardware family** is what its models share: its maker, its enclosure and power, its USB and how it reaches firmware mode, its recovery, its identity's maker byte, the shape of its SysEx header, its support pages' pattern and its look.
  - It is a `Hardware` with no jacks of its own, plus a list of **models**.
- **A model** is the family with its own differences: its id and name, its identity's model byte, its jacks and `through`, its manual and releases, and its numbers (patches, slots, patch size).
  - `hardwareOf(family, model)` folds the two, the model's word over the family's; jacks are always the model's.
  - The LiveTrak becomes the first family rewritten this way, with no change in behaviour (`zoom-livetrak`: the L6 and the L6max).
- **A driver is a model's hardware folded with the release a unit runs** (decision 077, unchanged). Each model has its own stock line, because Zoom releases per model.
  - What the models share in code (the identity read, program change, the tuner, a SysEx request) is the family's **feature vocabulary**: features parameterized by the model's byte and numbers, added by each stock line.
  - Code is the vocabulary, a firmware is data (077 §4). Their bytes are written once, in the family's folder (`src/core/devices/zoom-ms/`).
- **A community firmware is a line branching from a stock release**: `zoom-ms-70cdr-zfe`. What it changes is its effects list, which is data, so it is a firmware page (077 §4) when the owner's unit runs one.
- `Driver.family` names a driver's family, so the Devices view and **Add device** list drivers by family, then model.

### 2. What the MS-70CDR's driver does first

- **Hardware, from Zoom's manual:**
  - `inputs`: one jack of 2 channels, its L the one a mono cable takes (#204 adds that to a stream as `mono: 1`);
  - `outputs`: likewise;
  - `usb`, USB, carrying MIDI both ways by the community's word;
  - `through`: inputs to outputs, "Mono and stereo operation" [read: Zoom's product page, 2026-12-09];
  - recovery: Zoom's updater in firmware update mode, both cursor keys held while USB is plugged in [read: its manual, "Updating the Firmware"].
- **Stock line `zoom-ms-70cdr`:** releases 1.00 and 2.10 as Zoom's page and the community name them. Its features on `midi@1.0`, each with its source:
  - **identity:** the inquiry read as model `61` and its version; a read, so it may be sent;
  - **program change** 0–49: a parameter (decision 074), sent within the person's allowance (decision 073), a patch number recalled, nothing written;
  - **the current program read** (`33`).
- **Writes, by the community's notes** (the owner, 2026-12-09: "community notes accepted", so g200kg's and shooking's notes are the source decision 004 asks for):
  - editor mode, the edit buffer sent (`28`), a parameter (`31`) and a store (`32`) may be built;
  - each needs its way back first: the edit buffer read (`29`) before it is sent or edited, the patch a store overwrites read (`09`) and kept as a snapshot before it is stored;
  - each is said in the community's words with its source, run first on the owner's unit (cell-universe#60), and is experimental (decision 073) until it has been;
  - editor mode is always left (`51`) after a read or an edit;
  - nothing beyond the commands those notes name is sent: zoom-explorer warns that unknown longer messages can brick a pedal.
- **Found:** a port of any name that answers the inquiry as `52 61` is a MS-70CDR. The generic driver (decision 081) hands it over on Read. Its port's name is written in `docs/devices.md` once seen.
- **Roles** (decision 102): `effect`. It has no voice, so the probe (decision 099) hears it only through a send that returns.

### 3. A device added by hand

- **Add device…** is a library action in the head of the **Devices** view, in place of "New Circuit Tracks patch". That one stays in the Instruments view and as "New patch" on a Circuit Tracks' page.
- It is also on a **setup's page**, where it adds the device to the setup in the same change.
- It asks for a driver by family and model, a title, and optionally the release it runs (`firmware:`, said).
  - It writes the same `kind: device` page a found device gets, with no `port` and no `audio`, so the device is claimed when it is first plugged in (`pageFor`, #196).
  - A device that is never plugged in (a pedal with no USB in use, a speaker, a microphone) keeps its page all the same: its jacks are what a setup needs.
- No format change: a device page has always been allowed to have no `port`.

## Why

- **Families, not copies:** the MS-50G, MS-60B and MS-70CDR share an enclosure and a protocol and differ in jacks and slots. Written once, a fix in the family reaches every model. The LiveTrak's spec function is the same idea, unnamed.
- **The MS+ a family of its own:** its USB, its jacks and its documented MIDI differ from the originals'. Treating it as a model of `zoom-ms` would make the family the union of two.
- **A stock line per model:** Zoom releases per model, at different versions (g200kg's MS-50G answered 3.00 and its MS-70CDR 1.00), and the patch size changed with the 70CDR's firmware. A shared line would assert a sameness no source shows.
- **The community's MIDI as the source:** no vendor documents it, and the owner accepts the community's notes in its place; reading first is what gives a store its way back.
- **Add device in the Devices view and on a setup:** those are where the owner meets a device that isn't plugged in. A patch made for one driver is not the Devices view's business.

## Consequences

- `src/core/devices/firmware.ts` gains `HardwareFamily` and `hardwareOf`, and `Driver` gains `family`. The LiveTrak moves onto them, with no behaviour change, held by its tests.
- `src/core/devices/zoom-ms/`: the family and its three models' identities; the MS-70CDR's jacks and stock line in full; the MS-50G's and MS-60B's jacks once read from their manuals. `planned.ts` loses `zoom-ms`.
- The generic driver hands a port over to a driver whose identity it answers to; the MS-70CDR is the first.
- The Devices view's and a setup's **Add device…**: an app action and a dialog, with a test that its page is claimed when plugged in.
- The hub's glossary gains _hardware family_ and _model_ (this sense) before files carry them (rule 11).
- Writes to the pedal (editor mode, a patch sent or stored) follow the community's notes, each with its way back first and experimental until run on the owner's unit.
- Built by [144](144-a-driver-is-a-package.md): `HardwareFamily`, `hardwareOf` and `Driver.family`, the LiveTrak folded from its family; `Driver.identity` and the generic driver's hand-over; the MS-70CDR's driver (#207). Not built: the MS-50G's and MS-60B's jacks, the writes, and Add device (#212).
