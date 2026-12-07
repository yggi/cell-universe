# 096 · A tree's row reads at a glance, and the MIDI tab is a grid

**Date:** 2026-12-07 · **Status:** proposed (the owner, 2026-12-07: "smart entries in the tree on the left and a better midi list in the midi sidebar on the right. build a smart tree entry that can fold, has a (smart) icon, subtitles, alert state, quick action, so samples can be previewed directly in the tree, devices show their smart icon (or the whole pill) not only a green dot. offline devices fold under 'offline' or warn if they are expected in the loaded setup. midi overview in the midi sidebar should show a grid with rows for online devices with smart icon and columns for clock, transport, channels, notes, cc; in and out each with activity. try to create a dense and informative overview, while keeping it beautiful.") · Builds on [032](032-one-tree-and-panes-sized-by-hand.md), [076](076-the-side-pane-is-four-tabs-of-the-bars-icons.md), [085](085-a-devices-look-and-the-app-at-a-glance.md) [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md) and [095](095-this-computer-leads-a-run-and-routes-midi-through-webmidis-matrix.md)

## Context

The tree's rows were a title with a kind's code: a device a dot, grey or white, a recording heard only from its page, a setup no word on its devices.
The MIDI tab listed the devices as pills and the log's last lines, so what each device sent and was sent (a clock, a Start, the channels, notes, a knob) took reading the log.

## Decision

1. **A tree's row is a `TreeEntry`** (`src/ui/TreeEntry.svelte`, staged for cell-ui): an icon, a title and a subtitle under it, a mark when it wants a look (amber) or warns (red), a measure or a count, and a quick action at its end that acts without opening the row, shown while the row is pointed at, focused or chosen, always where it is pinned or on a touch screen; it folds as `TreeView` folds its row.
2. **A device's row is its icon** (decision 085), lit, dim or ringed as it is, with what it is and the port it speaks by under its title, or when it was read while it is away.
3. **The devices away fold under Offline**, open by itself only while none is here; **a device the loaded setup, the clock or the patch the app runs on expects stays at the top while away, warned**, why under its title, and the Devices head warned.
4. **The loaded setup is the one last loaded or run on in this browser** (`setups.loaded`, kept as `setup-loaded`; Load and decision 095's "Run the app on it" both set it), or the one the person marks from its row's quick action, which sends nothing; its row says how many of its devices are here, amber while one is missing.
5. **A recording or a MIDI score is heard from its row** (`PlayButton`), its Stop pinned while it plays.
6. **The MIDI tab's devices are a grid** (`src/app/side/MidiGrid.svelte`): a row per device on MIDI, its icon and title with its port, then an in row (what it sends) and an out row (what the app sends it), each with its activity light, its clock's tempo pulsing on the beat, its run (Start, Continue or Stop, MIDI's transport, as decision 095 words it) and position, its 16 channels lit, its last note in its pitch colour with how many are held, and its last control change as a number and a bar, its name in the title; a value bright as it passes, plain for 5 s, then faint.
7. **A device's part in the clock and the patch is checked against what passes** (decision 095's words): `leads`, amber while no clock is heard from it; `follows` this computer, quiet while its run is stopped, `waits` in red while it runs and no clock is sent to it; `patch →` or `←` where the app's patch passes its playing on or to it, each crossing in the title. The setup graph's badges say what the cables allow; the grid says what reaches the port.
8. **The traffic is tallied in core** (`src/core/midi/tally.ts`, per port and way, merged per device) from the log's tap (`src/app/traffic.svelte.ts`), and only listened to.

## Why

- **A row says what a page is before it is opened**: a device's look, where it is and whether it is missed are what the person checks before playing.
- **Away is the usual state of most devices**: folded, they stop pushing the ones here down the tree; expected and away is a problem, so it stays in sight and in red.
- **Hearing a sample where it is listed** is how a crate is auditioned; opening each page to hear it was a page change per sound.
- **A grid answers "is it talking, on what, and is it in time"** at a glance, both ways, without the log's scroll.

- **The grid only watches decision 095's run and patch**: this computer's ticks are tapped at the times they are scheduled, so a follower's out row reads the run's tempo and place, Song Position and Continue included; a message the patch forwards goes out through `devices.play` and shows on its target's out row; nothing here sends.

## Consequences

- `src/core/midi/tally.test.ts` holds the counts, held notes let go by note-off, All Notes Off and Stop, the channels, the clock and its run, and a device's ports merged.
- `node tools/overview/e2e.mjs` hears the kick from its row, sees the Circuit Tracks' row as its icon, its note, control change and clock in the grid, its setup expected and the device warned when unplugged, then folded under Offline once let go.
- The quick action of other rows (a device's Read, a setup's Load) is open: each sends something, so each wants its own word.
