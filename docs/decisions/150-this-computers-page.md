# 150 · This computer's page: its keys, its run and its recorder on the page every device has

**Date:** 2026-12-12 · **Status:** accepted (the owner, 2026-12-12: "accept 150 and go ahead with run edit manage"; "decision accepted, do the engines step first"), proposed as mockups (the owner: "make a proposal for the page(s) needed for recorder, tools, keys") · Builds on [078](078-this-computer-is-one-device-its-interfaces-its-ports.md), [106](106-the-matrix-whole-keys-outputs-profiles-and-the-clock-heard-back.md), [146](146-a-driver-declares-its-tools-and-its-look-opens-them.md), [147](147-a-devices-pages-in-four-tiers.md) and [149](149-a-driver-is-hardware-plus-a-stack-of-layers.md)

## Context

This computer is a driver package with layers (decision 149), but it has no page: it is no library page, so decision 147's Overview, Use, Edit and Manage never open for it.
What it does is spread over five places: its keys and its clock deck in the right pane's MIDI tab, its output, interfaces and background recorder in the audio tab, the sample recorder in the Record view, its permissions and output in Settings › This browser, its browser's facts in the Drivers view.
The mockups are drawn with the app's own components and core's facts (`LOCAL_DRIVER`, `LOCAL_LAYERS`, `rolesOf`, `hostFacts`, `HOST_WORDS`, `outputRouting`) in `tools/mockups/Computer.svelte`, pictured into [150/](150/); the browser read, the setup, the inputs, the voices and the takes are illustrative.

## Proposal

1. **This computer gets the page every device has, at its own address** (`#/devices/computer`, its name in routes; `~` is a tier's mark), drawn by decision 147's tiers from its driver like any device's ([pc-overview](150/pc-overview.png)): its look, the browser and platform, its roles, a card a role, how it stands. The right pane's tabs keep their glances, each linking to its sub-page.
2. **Use › Keys** ([pc-keys](150/pc-keys.png)): today's keys (the MIDI tab, the patch's Keys row) with the voice they play chosen beside them, its own voices first (the instruments of cells and the browser's synth, its engines' voices), the devices' after; "Pass on as the patch says" keeps decision 106.
3. **Use › Run** ([pc-run](150/pc-run.png)): decision 147's Run, shown by its clock layer alone, its body today's clock deck with who follows it and whether each was heard back.
4. **Use › Record** ([pc-record](150/pc-record.png)): the sample recorder and the background recorder on one sub-page, its inputs and their levels under them, its takes listed.
5. **Edit › Audio** ([pc-audio](150/pc-audio.png)): its output and who chooses it, its own interfaces as its ports (078), its inputs with what the browser allowed; Edit › MIDI and General as for any device.
6. **Manage › Device** ([pc-device](150/pc-device.png)): what this browser offers, each API with what it is for, its layers each with whether this browser can do it, the library's home here and the build; Manage › MIDI log as for any device.

### Its sub-pages

Built is on a device's page today; elsewhere is built but reached from another view; new is not built.

| Tier     | Sub-page | Today                                                | Standing  |
| -------- | -------- | ---------------------------------------------------- | --------- |
| Overview | —        | the Drivers view's host facts                        | new       |
| Use      | Keys     | the MIDI tab's keys, the patch's Keys row            | elsewhere |
| Use      | Run      | the MIDI tab's clock deck                            | elsewhere |
| Use      | Record   | the Record view, the audio tab's background          | elsewhere |
| Edit     | General  | (147's, for any device)                              | built     |
| Edit     | MIDI     | the setup's patch, the MIDI tab's grid               | elsewhere |
| Edit     | Audio    | the audio tab's output, Settings › This browser      | elsewhere |
| Manage   | Device   | the Drivers view, Settings › Storage, the system tab | elsewhere |
| Manage   | MIDI log | the MIDI log view                                    | elsewhere |

## Gaps

1. **No page to keep**: a device page holds notes and the person's word on its roles; this computer has none, so they are kept in this browser first. A computer's own page, one per machine, with `computer` still what routes say, is a format question (decision 149's step 6).
2. **A keys layer needs the engines**: built first (decision 149's step 3), its voices this computer's engines' (`hostVoices`); a `keys` tool (Use, synthesizer) given by a layer follows.
3. **Its recorder is no `Driver.recorder`**: decision 142's recorder records onto a jack's medium; the computer records into the library, so its layer needs `onto: 'library'` or a recorder of its own kind.
4. **A recording names no device it came from** (147's gap 4): its takes are found by where they are kept until a `from:` exists (a format question).
5. **Run has two shapes**: 147's Run starts and stops a device following this computer; on the computer it is the leader's deck.
6. **Its roles from its layers**: its clock gives sequencer, its MIDI out control; recorder, synthesizer and interface need their layers' facts.

## Consequences

- No format change and nothing new on the wire: every sub-page moves what the app does today.
- Its tools (146) come as its layers give them: `keys`, `run` and `record` its Use tools, so its look's parts can open them.
- Built in this order once accepted: the page at its address with the sub-pages that exist (Run, Edit, Manage), then Record (gap 3), then Keys (gap 2, after the engines).
- Built: the page at `#/devices/computer`, a page of the app's (`src/app/host-page.ts`), no file: always here, no tags, properties, probe or history; Use › Run the clock deck, Edit › Audio its output and who chooses it, Edit › General every setup, Manage › Device the browser, its APIs and its layers (`HostDevice.svelte`); reached from the Devices view's head and the setup graph's computer node.
- Built next: Use › Record, the sample recorder and the background recorder side by side over this session's takes (`HostRecord.svelte`, the takes shared with the Record view as `Takes.svelte`), no driver's `recorder` (gap 3 stands for a recorder layer); Use › Keys, its keys with the voice they play chosen beside them, cells' instruments first (`hostVoices`), a device's voices on their channels, else passed on as the patch crosses them (`HostKeys.svelte`). The browser's synth plays scores alone, so it is no voice of the keys; a `keys` layer and tool (gap 2's second half) follow.
