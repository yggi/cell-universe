# Devices

What is known of each target, from where, and how sure.
Markers as ep133-sysex uses them: **[verified]** run on hardware, **[read]** in a document or a sibling's file, **[searched]** a search result not yet opened, **[memory]** recalled and to be checked.
A device's recovery story decides when it may be written ([decision 004](decisions/004-writes-follow-others-and-need-a-way-back.md)).

## The first targets

### Teenage Engineering EP-133 K.O. II

- **Protocol:** ep133-sysex, pure TypeScript, read-only by design; framing, request ids, 7-bit packing, paging, the node address space, metadata, `GET` and `PLAYBACK` [verified on OS 2.5.1, ep133-sysex `HANDOVER.md` @ ca8d819].
- **Samples:** mono s16 at 46,875 Hz as stored; the device advertises `channels: [1,2]` and `samplerate.range: [1,65535]` as accepted input [verified, KO-Multitool `ROADMAP.md` @ 8b4b49e].
- **Download:** 324 bytes a page, about 65 kB/s; the 40 MB library in about 10.5 minutes, resumable by offset [verified, KO-Multitool `docs/DIRECTION.md` @ 8b4b49e].
- **Projects:** samples, pad assignments and sound parameters; sequences are not reachable over SysEx, so a backup must say it holds none [verified, same].
- **Upload:** not implemented; the write tier is ep133-sysex's to open, by replaying traces of TE's own Sample Tool.
- **Recovery:** TE's web firmware updater [memory].
- **First capability:** `SampleStore` and `ProjectStore` read, `OpaqueBackup`, `Audition` (through the device's speaker).

### Novation Circuit Tracks

- **Patches:** the synth patch SysEx format is documented in Novation's Programmer's Reference Guide [searched: [scribd copy](https://www.scribd.com/document/766680700/Circuit-Tracks-Programmer-s-Reference-Guide-v3); [the original Circuit's](https://fael-downloads-prod.focusrite.com/customer/prod/downloads/Circuit%20Programmer%27s%20Reference%20Guide%201.3_1.pdf)].
- **Samples, projects, packs:** through Novation Components; samples converted to 48 kHz mono 16-bit; a pack is a `.circuittrackspack` [searched: [Components guide](https://support.novationmusic.com/hc/de/articles/360020976619-Circuit-Tracks-Components-guide), [packs](https://support.novationmusic.com/hc/en-gb/articles/4405239706770)]; no public reverse engineering of the transfer found.
- **Prior art:** a bank writer for the original Circuit, with its checksum [searched: [grinsted's gist](https://gist.github.com/grinsted/3fb39aa61accbe8ef2c1aa678c074153)].
- **Recovery:** firmware through Components, a bootloader mode at power-up [memory].
- **First capability:** `PatchBank` by the vendor's spec; samples and projects opaque until Components' traffic is recorded.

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
