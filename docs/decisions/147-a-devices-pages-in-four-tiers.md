# 147 · A device's pages in four tiers: Overview, Use, Edit and Manage, their sub-pages from its driver

**Date:** 2026-12-12 · **Status:** proposed as mockups (cell-universe#232, from the owner's nag list #229: "a clean structure for every device's pages": an Overview on every device; Use per role, "an interface records, an instrument or an effect is auditioned, a sequencer is started and stopped, and maybe its sequence edited, saved and loaded"; Edit "generic: its checks, history and presets, and how it relates to setups", with "sub-pages by jack: MIDI shows and maps the connections and controls to and from the device within the setup; Audio shows and maps its audio connections within the setup" and "sub-pages by role: a recorder gets Recordings, a sampler Samples, a synthesizer Patches"; Manage "delete, driver information, probe, additional controls") · Builds on [130](130-a-devices-page-its-face-and-roles-its-control-page-its-tools.md), [134](134-a-compact-page-head-its-tiers-and-a-face-full-screen.md), [136](136-the-nag-lists-first-round.md), [137](137-names-settled-renamed-where-they-mislead-kept-where-context-tells.md), [139](139-three-tiers-device-configuration-and-state.md) and [146](146-a-driver-declares-its-tools-and-its-look-opens-them.md)

## Context

A device's page today has six parts in one row: Overview, Use, Edit, On it, For it and Manage, the open one's tools after its name (134); Use holds the Remote and a driver's live tools, Edit its editor and Controls, Manage firmware, Read and the MIDI log; On it its history and what it holds, For it the pages made for it.
Decision 139 grounds the three tiers (Manage what a device is, Edit how it is configured, Use the state it is in), and 146 has every driver declare its tools in core.
What a device does by its role is scattered: an audition is a tool of some drivers, recording is the Record view, starting and stopping is the setup graph's foot, a device's routes are the setup's page alone, its checks are Checks.
The mockups are drawn with the app's own components and the drivers' declared roles, jacks and tools (`tools/mockups/TierPage.svelte`, `tools/mockups/tiers.ts`), at `/tools/mockups/#t-<device>-<tier>-<sub>` of the dev server, pictured by `IDS=t- node tools/mockups/shots.mjs` into [147/](147/); the setup, history, checks and pages they show are illustrative.

## Proposal

1. **Four tiers, one row: Overview, Use, Edit, Manage** ([t-ct-overview](147/t-ct-overview.png)): On it and For it go into Edit; the open tier's sub-pages follow its name (134's row), each its own address; every sub-page is two taps from the Overview (its tier, then it), and a role card's quick action opens one in a tap.
2. **The Overview**: its look, port, firmware and the setup it is in, an instrument's keys on a voice (as today); a card a role, its two quick actions each a sub-page's, tagged with its tier › sub-page; a line of how it stands, its checks' three tiers (Device, Wire, Interplay) and its last change, in place of today's On it / For it line ([t-l6-overview](147/t-l6-overview.png), [t-gen-overview](147/t-gen-overview.png)).
3. **A tier's sub-pages come from the driver alone**, so the generic driver's are drawn as the Circuit Tracks' are (`subsOf` in `tools/mockups/tiers.ts`):
   - **Use**: its remote control and its driver's other Use tools first (Remote, the L6max's Mixer), then one a role: **Audition** for an instrument or an effect, **Record** for an interface or a recorder, **Start · stop** for a sequencer.
   - **Edit**: **General** on every device; **MIDI** where it has a MIDI jack or port and **Audio** where it has an audio jack (or a role that makes sound); **Patches**, **Samples** or **Recordings** where a role's driver can keep them (a patch tool, sample slots, a recorder); its driver's Edit tools after (the patch editor).
   - **Manage**: **Device** (its driver and the maker's documents, its firmware, a Read into a snapshot, its page deleted), **Probe**, **MIDI log**, then its driver's Manage tools.
4. **Use by role** ([t-ct-control-audition](147/t-ct-control-audition.png), [t-l6-control-record](147/t-l6-control-record.png), [t-ct-control-run](147/t-ct-control-run.png)): an instrument auditioned on a voice by its tag's audition or its keys, an effect played through with a recording or a cells instrument into its inputs; an interface recorded from, its USB tracks chosen, or its card read in by Import; a sequencer started, stopped and continued by the clock's run (080), sent only while this computer leads its clock. Nothing new on the wire: arming the L6max and a sequencer's patterns stay undone, undocumented over MIDI (004).
5. **Edit › General** ([t-ct-edit-general](147/t-ct-edit-general.png)): its checks, its history (today's On it), its presets (145) with Keep as preset, and the setups it is in, the one the app runs on first.
6. **Edit's jack sub-pages read the setup the app runs on** ([t-ct-edit-midi](147/t-ct-edit-midi.png), [t-ct-edit-audio](147/t-ct-edit-audio.png), [t-l6-edit-audio](147/t-l6-edit-audio.png)): its jacks as its driver declares them, each with its count of routes; the setup's routes to and from them, their channels (127), their cable and whether a check heard them; MIDI also the setup's controls bound from it (129, today's Controls folded in) and its clock, who leads it and where it passes it on (095). With no setup loaded they say so and offer to make one of what is plugged in or to run the app on one ([t-gen-edit-midi-nosetup](147/t-gen-edit-midi-nosetup.png)).
7. **Edit by role** ([t-ct-edit-patches](147/t-ct-edit-patches.png), [t-ct-edit-samples](147/t-ct-edit-samples.png), [t-l6-edit-recordings](147/t-l6-edit-recordings.png)): a synthesizer's patches, each loaded into a synth in a tap (the Patches tool moved from Use); a sampler's samples and packs in one list (today's On it and For it); a recorder's recordings, made from it here or imported from its card.
8. **Manage** ([t-ct-manage-device](147/t-ct-manage-device.png), [t-ct-manage-probe](147/t-ct-manage-probe.png), [t-gen-manage-device](147/t-gen-manage-device.png)): the probe in its parts, a tier each (139, #242), a sub-page in place of a dialog from the head; a device no driver knows offers Choose a driver… here (144's hand-over).
9. **Every old address is kept as a redirect**, and the tiers are renamed in code with this rework (137): `DevicePart` → `DeviceTier`, `route.part` → `route.tier`, `PART_LABELS` → `TIER_LABELS`, `partsHere` → `tiersHere`; Use's id and address stay `control` (136).

| Old address        | New address                                                                          |
| ------------------ | ------------------------------------------------------------------------------------ |
| `~do`              | `~control` (as today)                                                                |
| `~on`              | `~edit/general` (its history), or its role's list (`~edit/patches`, `~edit/samples`) |
| `~for`             | `~edit/general` (pages for it)                                                       |
| `~control/patches` | `~edit/patches`                                                                      |
| `~edit/controls`   | `~edit/midi`                                                                         |
| `~manage/firmware` | `~manage/device`                                                                     |

### Sub-pages of the three devices

Built is on a device's page today; elsewhere is built but reached from another view; new is not built.

| Device         | Use                                                                      | Edit                                                                                                               | Manage                                                  |
| -------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Circuit Tracks | Remote (built), Audition (elsewhere), Start · stop (elsewhere)           | General (new), MIDI (new), Audio (new), Patches (elsewhere: Use), Samples (elsewhere: On it), Patch editor (built) | Device (elsewhere), Probe (elsewhere), MIDI log (built) |
| L6max          | Mixer (built), Audition (elsewhere: Play through it), Record (elsewhere) | General (new), MIDI (new), Audio (new), Recordings (new)                                                           | Device, Probe, MIDI log                                 |
| generic        | Remote (built), Audition (elsewhere)                                     | General (new), MIDI (new), Audio (new)                                                                             | Device (with Choose a driver…), Probe, MIDI log         |

## Gaps and improvements found

1. **Patches between Use and Edit**: the issue puts a synthesizer's Patches under Edit, decision 139 calls choosing a stored patch Use; the mockups keep loading a Use act on an Edit page. The alternative: Patches stays a Use sub-page and Edit keeps the editor alone. The owner's call.
2. **No query lists the setups a device is in** with what each loads of it: setups name devices, so Edit › General scans setups' pages.
3. **A MIDI route's channels are not in format 7** (an audio route's are, 127): the MIDI sub-page draws them from the setup's `patch`, a channel a voice; a route's own `channels` for MIDI would be a format change (stop and ask).
4. **A recording names no device it came from**: Recordings needs a `from:` on a recording's page, written by record-from and Import's multitrack (a format change, stop and ask).
5. **The generic driver declares no jacks**: its MIDI is its port, its audio unknown; Say its jacks… would keep the person's word on its page as 102's roles are (a format question).
6. **An audition is not one thing yet**: some drivers declare an Audition tool, Play through it is an action, a device's voice is played by `play.svelte.ts`; one sub-page needs one provider of what a role auditions with.
7. **Record from a device needs the Record view to take a device chosen**: record-from runs from a device's action today, the tracks' choice in the Record view.
8. **Start · stop is the setup graph's** (080): the sub-page needs the clock's run reachable for one device, and says when this computer doesn't lead it.

## Consequences

- To build, in this order: the tiers' rename (137) and the four-tier row with On it and For it folded into Edit, their addresses redirected; Edit › General; the jack sub-pages over the loaded setup, with no setup's offer; Use by role; Manage's sub-pages; the Overview's quick actions to sub-pages.
- Every sub-page is derived from driver facts (`roles`, `jacks`, `tools`, `samples`, `recorder`), so a new driver gets its pages without app code (144, 146); the derivation moves from `tools/mockups/tiers.ts` into `src/app/contrib/`.
- Nothing new on the wire: Start · stop sends only the clock's run 080 sends; arming the L6max and a sequencer's patterns wait for a vendor source (004).
- Gaps 3, 4 and 5 are format questions and wait on the owner; the rest are built with the pages.
- The mockups go once these pages are built; the tool stays.
