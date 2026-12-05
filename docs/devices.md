# Devices

What is known of each target, from where, and how sure.
Markers as ep133-sysex uses them: **[verified]** run on hardware, **[read]** in a document or a sibling's file, **[searched]** a search result not yet opened, **[memory]** recalled and to be checked.
A device's recovery story decides when it may be written ([decision 004](decisions/004-writes-follow-others-and-need-a-way-back.md)).

## The first targets

### Teenage Engineering EP-133 K.O. II

- **Protocol:** ep133-sysex, pure TypeScript, read-only by design; framing, request ids, 7-bit packing, paging, the node address space, metadata, `GET` and `PLAYBACK` [verified on OS 2.5.1, ep133-sysex `HANDOVER.md` @ ca8d819].
- **Samples:** raw little-endian s16 PCM, `NNN.pcm`, no container, mono at 46,875 Hz in the stock library [verified on OS 2.5.1, ep133-sysex `docs/protocol/audio-format.md` @ v0.2.0]; material below 46,875 Hz is said to be stored at its own rate [borrowed, same], so a slot's `samplerate` and `channels` are read from its metadata, 46,875 Hz mono when it states none; the device advertises `channels: [1,2]` and `samplerate.range: [1,65535]` as accepted input [verified, KO-Multitool `ROADMAP.md` @ 8b4b49e].
- **Download:** 324 bytes a page, about 65 kB/s; the 40 MB library in about 10.5 minutes, resumable by offset [verified, KO-Multitool `docs/DIRECTION.md` @ 8b4b49e].
- **Projects:** samples, pad assignments and sound parameters; sequences are not reachable over SysEx, so a backup must say it holds none [verified, same].
- **Upload:** not implemented; the write tier is ep133-sysex's to open, by replaying traces of TE's own Sample Tool.
- **Recovery:** TE's web firmware updater [memory].
- **Identity:** the Universal Device Inquiry's reply `F0 7E 33 06 02 00 20 76 20 00 01 00 00 00 00 00 F7` [verified: a first-party trace, ep133-sysex `src/testing/fixtures.ts` @ ca8d819].
- **Read here** (`src/core/devices/ep-133.ts`), ep133-sysex v0.2.0's safe tier and nothing else (its `SAFETY.md`): the inquiry; `GREET` (product and OS; the serial number left out, as ep133-sysex's reports leave it out); `FILE_INIT`; `LIST` of `/sounds` (node 1000) by page; `METADATA GET` of each slot, paged (its name, rate, channels); and, when audio is pulled, a `STAT` of each slot's node, then `GET_INIT` and `GET_DATA` of it (no slot opened without a clean `STAT` first, ep133-sysex `SAFETY.md` rule 2 @ v0.2.0), page by page with the page echo checked [each command verified on OS 2.5.1, ep133-sysex `docs/protocol/commands.md` @ v0.2.0; the order KO-Multitool's, `src/App.svelte` and `src/lib/device/download.ts` @ 8b4b49e, run on hardware there]. Run here against ep133-sysex's `FakeDevice` only, not yet on hardware.
- **Into the library:** a snapshot placing every slot (`001`–`999`, the device's name for it, the item's hash when held); a pulled slot kept as a recording, `recordings/ep-133/<name>-<hash8>.wav`, the device's bytes under a 44-byte RIFF header, nothing resampled (KO-Multitool `src/lib/audio/wav.ts` @ 8b4b49e); a placement keeps the slot's `crc` as the device reports it in the slot's metadata ([decision 018](decisions/018-a-placement-keeps-the-devices-checksum.md); seen in ep133-sysex's `FakeDevice` capture, `src/testing/fake-device.ts` @ v0.2.0, read), and a slot whose `crc` is the one the last snapshot placed, its item held, is not pulled again; where either `crc` is unknown, the same name and length decide.
- **Ports:** `/ep[-\s]?133/i`, `/k\.?o\.?\s*(ii|2)/i`, `/teenage/i` [read in code: KO-Multitool `guessPort` @ 8b4b49e].
- **First capability:** `SampleStore` read (done: listed, and pulled as WAVs); `ProjectStore` read, `OpaqueBackup`, `Audition` (through the device's speaker) next.

### Novation Circuit Tracks

- **Packs:** a `.circuittrackspack` is a zip: `index.json` (`{name, color, product: "circuit-tracks", version: "2.0", projects[64], samples[64], patches[128]}`, each entry `{name, url}`, its place the slot; an empty slot listed with no file), `projects/project_N.ncs`, `samples/sample_N.wav`, `patches/patch_N.syx`; no checksum [read in code: spiffomatic64/circuit-tracks-to-og `archive.py` @ 14290fa, Ondrysak/ncstool `pack.rs` @ 8d70299; GuinanNo1/RosettaGM `tools/make_pack.py` @ 7a0edce, said to have loaded on hardware]. Read and built here ([decision 009](decisions/009-circuit-tracks-packs.md)), run against a fixture written by Python's zipfile, not yet against a pack from Components.
- **Samples:** 48 kHz mono 16-bit [read: Novation's Components guide]; 196.6 s a pack, 98.3 s a sample [claim: RosettaGM's notes].
- **Patches:** 340 bytes: 0–15 the name, 16 category, 17 genre (the categories' names as Components shows them, 0 None to 14 Voc [read in code: Ghillermo/CIRCUIT-HACKS-RC `tools/sd_app.html` lines 142–150 @ a79a2df]), 32–123 parameters, 124–203 the mod matrix, 204–339 the macros; "Replace Current Patch" `F0 00 20 29 01 64 00 <synth> 00 <340> F7` (RAM), "Replace Patch" `… 64 01 <0–63> 00 <340> F7` (flash), at least 20 ms apart [read in docs: Programmer's Reference Guide v3, pp. 13–15]. A pack's files are the 350-byte form; some hold a 352-byte form [read in code: FalseP0sitiv3/Circuit-Toolz `sysex.js` @ 06247d7]. How flash slots 64–127 are addressed is unknown.
- **Current patches read:** the Current Patch Dump Request `F0 00 20 29 01 64 40 <00|01> F7` is answered over USB by a 350-byte Replace Current Patch [read in docs: Programmer's Reference Guide v3, p. 14]; namirsab sends a 10-byte form with a trailing `00`, which this driver does not [read in code: circuit-tracks-tools @ f064cee]. Run here against a fake device only.
- **Ports:** "Circuit Tracks MIDI" on macOS [read in a recording: namirsab `midi-monitor/sysexprojectsend.mmon` @ f064cee]; its main port is the one Components picks, a name with "Circuit Tracks" and none of MIDIIN, MIDIOUT, MIDI 2, MIDI 3, DAW, DIN or Bootloader [read in code: Ghillermo/CIRCUIT-HACKS-RC `tools/sd_app.html:2654` @ a79a2df]. Windows', Linux's and Android's names are not known.
- **Identity:** the guide documents no identity reply; CIRCUIT-HACKS-RC sends the Universal Device Inquiry and takes a reply from `00 20 29` with `01 64` at bytes 8–9 [read in code, same file] — not sent here until run on hardware.
- **Projects:** 160,780 bytes, magic `USER`, each with its own copies of synth 1's and 2's patches [read in code: ncstool @ 8d70299].
- **Sending:** Components, over a SysEx file protocol (`F0 00 20 29 01 64 03 …`: sessions, write init, data in 8,192-byte blocks with a CRC-32, finish) reverse-engineered for projects and patches, not samples [read in code: namirsab/circuit-tracks-tools `docs/sysex-file-protocol.md` @ f064cee, MIT]; no open tool uploads samples. CIRCUIT-HACKS-RC speaks the whole file protocol (sessions, lists, reads and writes of projects, patch banks and samples, by acknowledgement rather than a fixed pause) and warns that a session opened twice corrupts the project in RAM [read in code: `tools/sd_app.html` @ a79a2df, MIT]; its byte-level specs are not public (cell-universe#5). The SD card's layout (`Tracks/<n> <name>/` with `meta`, `Patches` in hexbanks, `PCM`, `Sessions`) is not documented [searched: Novation's support article].
- **Recovery:** the pack loaded before a transfer is kept as a backup [searched: the Components guide]; a bootloader at power-on with Scales + Preset + Note [read: User Guide v3, p. 108].
- **Licences:** MIT: circuit-tracks-to-og, circuit-tracks-tools, webtracks, CIRCUIT-HACKS-RC (its own work; not Novation's firmware); GPL-3.0: Circuit-Toolz; MPL-2.0: RosettaGM; none: ncstool, CircuitPatchConverter. Only the MIT ones may be lifted from.
- **First capability:** packs read and built (done); the two current patches read (done); a patch sent to RAM; packs sent through Components until its traffic is recorded.

## Extensions

### Zoom MultiStomp (MS-50G, MS-60B, MS-70CDR, the MS+ pedals)

- **Prior art:** g200kg's zoom-ms-utility, a Web MIDI patch editor, with protocol notes in its `midimessage.md` [searched: [repository](https://github.com/g200kg/zoom-ms-utility)]; a newer community editor for MS and MS+ [searched].
- **Engine:** Zoom MS effects, shared across the models.
- **First capability:** `PatchBank`, by what the editors already do.

### Korg NTS-1 digital kit mkII

- **MIDI:** Korg's MIDI implementation, 2024-04-02 [searched: [Korg's download](https://www.korg.com/us/support/download/manual/0/933/5210/)].
- **Units:** oscillators and effects as user units, open C through the logue SDK, sent with KORG KONTROL Editor; not compatible with the first NTS-1's [searched: [editor page](https://www.korg.com/us/products/synthesizers/nts_1_mk2/editor.php), [logue-sdk](https://github.com/korginc/logue-sdk)].
- **Open:** whether units can be sent over SysEx; units compiled to WASM as a simulation.
- **First capability:** `Reference` and `ControlSurface` (L0).

### M-VAVE FM-1

- **Engine:** DX7-style FM; class-compliant over USB [searched: [Synth Anatomy](https://synthanatomy.com/2026/10/m-vave-fm-1-a-budget-friendly-dx-7-style-desktop-fm-polysynth.html)].
- **Prior art:** a browser patch librarian [searched: [Synth Anatomy](https://synthanatomy.com/2026/07/m-vave-fm-1-patch-librarian.html)]; Melodee, an alternative firmware with a web editor, so a flashing path exists [searched: [wiki](https://github.com/keremimo/melodee/wiki)].
- **Open:** whether it takes standard DX7 SysEx; if it does, one DX7 engine serves the FM-1, Dexed's patches and a simulation.
- **First capability:** `PatchBank`, by what the librarian does.

## Further

### Cells-based synths

- A virtual device whose transport is in-process: cells instruments, arpeggiators, sequencers and euclidean engines, fragments read by `@yggi/cells` ([decision 003](decisions/003-cells-items-are-fragment-files.md)).
- Heard through cells' renderer; rendered into samples for hardware.

### flow3r badge

- flow3r-aeiou's patches are declarative JSON over bl00mbox (the hub's `ATLAS.md` @ 50056cf, read).
- Open firmware, a recovery mode and a USB disk mode [memory]: the lowest-risk device to write.
- **Open:** compiling a cells instrument into a bl00mbox patch, a subset; a handshake with flow3r-aeiou.
