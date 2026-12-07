# 095 · This computer leads a run of its own, and routes MIDI through webmidi's matrix

**Date:** 2026-12-07 · **Status:** accepted (the owner, 2026-12-07: "continue the work on midi clock and transport … think even bigger: bringing the whole webmidi matrix to universe"; the four questions below answered as recommended) · Builds on [048](048-setups.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [076](076-the-side-pane-is-four-tabs-of-the-bars-icons.md) and [080](080-the-clock-followed-led-sent-and-kept-on-a-setup.md); changes what goes on the wire, and a setup page may carry a new optional key

## Context

Decision 080 sent a clock while a performance played, or the clock alone until stopped, always from the top at one tempo.
The owner asked for this computer as a master clock that sends the run (Start, Stop, Continue, Song Position), the clock drawn on the setup graph, the MIDI tab's clock reworked, and then for webmidi's whole patchbay in this app.
Decision 048 kept setups "a map, not a router", and left webmidi's routing to webmidi until a frontend shares it ([questions.md](../questions.md)); this app is that frontend now.

What webmidi v0.18.0 has, read at its tag:

- **The wire:** `ClockOut` sends a window's ticks with Start before tick 0, Song Position and Continue before any other first tick, and Stop after the last tick sent, and it drops a tick doubled where the grid moved; nothing in webmidi keeps a run, follows a clock, or runs `ClockOut` for a setup.
- **The patchbay, pure:** `SetupBook` and `Setup` (`src/core/setups.ts`: outputs, routes per context of row to output to a crossing, the channel 1–16, 0 as played, a set; the clock row as `Setup.clock`; panels; bridges), `forwardsOf` and `forwardsOfInput` (`src/core/forward.ts`: channel voice messages re-channelled, never a system message), `DeviceProfile` (drum map, bend, MPE, latency, named controls).
- **The patchbay, drawn:** `PatchMatrix`, `DeviceInspector`, `ChannelPicker`, `SetupPicker`, `MidiStatus` (`@yggi/webmidi/ui`, Svelte 5, coloured by `--wm-*`), presentational: each takes a book and hands back a new one.
- **Not shipped:** the runtime that moves bytes; each frontend wires it (webmidi's own page in `site/bay.svelte.ts`, not exported).

The overlap with what this app has:

| webmidi                               | here                                       | kept                                                                                   |
| ------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------- |
| `Setup.clock`, the matrix's clock row | a setup's `clock.followers` (decision 080) | ours: the clock row is drawn from it and written back to it                            |
| `DeviceProfile.latency`               | `clocks.offsets`                           | ours for now; one number per device when the inspector comes                           |
| `DeviceProfile.controls`              | named controls (decision 027)              | ours, as 027 says                                                                      |
| `MidiStatus`                          | the MIDI tab's Connection                  | ours                                                                                   |
| `SetupPicker`, the book's setups      | setup pages                                | ours: a setup is a page                                                                |
| `LinkMeasure`, `ThruMeter`            | nothing yet                                | webmidi's, for the clock heard back and the offset measured (cell-universe#105)        |
| a clock followed                      | `ClockFollower` (decision 076)             | ours, offered to webmidi when a second frontend follows a clock (the charter's rule 6) |

## Decision

### The run

1. **This computer's run is a value** (`src/core/midi/run.ts`): a tempo, and a grid while it runs or a place (in sixteenths) while it is stopped. Start begins from the top; Stop keeps the first sixteenth none of whose ticks was sent, where a follower that counted them stands; Continue begins there, so `ClockOut` sends Song Position and Continue; the tempo moves while it runs from where its ticks were sent up to, the tick kept; its place is set only while stopped.
2. **It is the app's one playback** (decision 067): the bar shows it and stops it; starting anything else stops it, with Stop sent. A follower plugged in while it runs picks up on the next sixteenth with Song Position and Continue; one unplugged is let go.
3. **The MIDI tab's clock is one deck**: who leads chosen in one place (nobody, this computer, a device plugged in or heard); while this computer leads, where it is, its tempo typed, nudged or tapped, Start, Continue, Stop and back to the top, and the devices that may follow it, each with its offset; while a device leads, its clock as heard; every clock heard below.
4. **The setup graph badges each node's part** (`clockRoles`, `src/core/setups/clock.ts`): it leads at a tempo, it follows, or it is chosen and no clock reaches it; the badges beat while the app runs on that setup's clock.
5. **Not sent:** a clock while nothing runs (the owner: only while running); its impact stays decision 080's.
6. **The words stay decision 080's**: the hub's glossary now has MIDI's sense of "transport" and says this project calls it the clock and its run.

### The matrix

7. **The patch is kept on the setup page** (the owner): an optional key `patch`, a reader that doesn't know it passing it by, so the format stays version 7. Its routes go from a row to a device's page, each a crossing as webmidi writes one (a channel 1–16, 0 as played, a list for several). The app's own patch is kept in this browser and is the current setup's, as its clock is; "Run the app on it" takes a setup page's clock and patch together.
8. **The rows, at first** (the owner): the clock, then each device whose MIDI comes into this computer, then the device's panels. The clock row is the setup's `clock.followers` where this computer leads, never a second list. A score's parts keep their targets (decision 069).
9. **Drawn by webmidi's `PatchMatrix`** on a setup's page, fed a book made from the page (one setup, its outputs the devices this computer sends MIDI to, keyed by page), its changes written back to the page with an Undo; its colours mapped from our tokens to `--wm-*`.
10. **The runtime is ours, on webmidi's pure functions**: each routed input listened to while the app runs on the setup, each message passed through `forwardsOf` and sent with `devices.play`, so every forwarded message is judged by the person's allowance (decision 073) and a SysEx or system message never passes. A runtime shared by three frontends is a candidate for webmidi's core (the charter's rule 6); proposed there once it holds here.
11. **Built in rungs**: the run, the deck and the badges, and the patch on a page with the matrix on a setup and the forwarding, are built (`src/core/setups/patch.ts`, `src/app/patch.svelte.ts`, `src/app/setups/PatchBlock.svelte`); panels as rows, the agent's patch tools, an output added or taken out from the matrix (today a setup's devices are its columns, and the matrix's × is undone at its next drawing), and the inspector's facts as a device's parameters are next, each its own pull request.

## Why

- **One model for what plays**: a setup already says who leads the clock; it now also says where this computer passes what is played, so the map and the routing never disagree.
- **webmidi's core is the family's** (the charter's rule 5): the crossings, the forwarding and the matrix are used at their tag, not copied, and what they lack here is added there.
- **Nothing sent unasked**: a crossing is drawn by the person, and each message it forwards is judged as one sent from a panel.

## Consequences

- What goes on the wire changes: Song Position and Continue when a run continues; the clock's ticks at a tempo moved while it runs; and an input's notes and controls forwarded to the devices the app's patch crosses it to, re-channelled.
- A setup page may carry `patch`, written down in [format.md](../format.md); the app's own patch is kept in this browser beside its clock.
- `node tools/clock/e2e.mjs` holds the run (Start, a tempo moved with no tick doubled, Stop, and Continue at the right Song Position) and the patch (a crossing drawn in the matrix, a note played passed on re-channelled, a clock never passed).
