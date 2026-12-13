# 158 · Devices by presence, a line that opens into its card; what a device says at a glance declared; the probe as a plan, its steps and its findings

**Date:** 2026-12-13 · **Status:** accepted and built (the owner, 2026-12-13, on the proposal and its mockups: "good improvements, go ahead"), asked for in the owner's words: "circuit tracks card: title squeezed by icons in header, action buttons pushed outside. midi template grid is huge, provides no value here and is an eyesore. use summary/expand for cards (or from pill to card), think about actually useful overview information. split between new ('seen but not kept'), known ('kept and seen') and offline ('kept and not seen'). another target: the probe-card", and "propose an improved layout and structure for it from generalized components, shared with other views and pages" · Builds on [037](037-a-page-is-its-blocks-a-driver-is-a-provider.md) (blocks declared), [081](081-a-generic-driver-and-a-devices-ports-told-apart.md) (a device's ports told apart, its pill and card), [101](101-a-device-probed-evaluated-captured-and-verified.md) and [139](139-three-tiers-device-configuration-and-state.md) (the device probe), [146](146-a-driver-declares-its-tools-and-its-look-opens-them.md) (its tools) and [156](156-a-tier-is-its-first-sub-page-a-setups-devices-routes-and-settings.md) (rule 7: a row's summary on a line, its details folded under it)

## Context

The devices view drew each device as `DeviceCard` with every block that said `compact: true` under it.
The card's head held its picture, its title, a link for each of its tools (thirteen on a Circuit Tracks) and its page's primary actions (Read, Pull samples) on one line, so the title wrapped to three lines and the buttons left the card.
Its body was each compact block drawn small: the facts its driver read (a cell for each, the MIDI templates among them), what each synth plays, the samples' two counts, and a table of where it speaks, its firmware and how much of its driver it can do.
Nothing chose what is worth seeing at a glance, and a device kept but away sat among those here.
The device probe was a form: a row of its roles' checkboxes (the head's chips again), a row of its parts' checkboxes, two rows of fields, four buttons (Probe, Capture, Verify, Keep the latency), then each tier's heading and its lines, and the capture's change as a long table.
The proposal was drawn as mockups with the app's components (decision 130's tool) before anything was built; the pictures here are of what was built, at a tablet held sideways ([158/](158/)).

## Decision

1. **One thing as a line that opens into its card** (`src/ui/Fold.svelte`): a chevron, a picture, a title that takes its room first, a word on what it is, a line of what it is doing now, how it stands and one thing to do; open, the same line heads a card whose body is the caller's.
   The facts go first as it narrows, then the word on what it is; the title is never squeezed by what follows it.
   `fresh` draws it dashed (seen, not kept), `dim` greys its line (kept, not here).
   A pill and a card are one component in two states.
2. **The devices view by presence** ([new, known and offline](158/devices-by-presence.png), [a device open](158/devices-lines.png), [cards](158/devices-cards.png)): **New** (found on its ports, not kept, open to say what adding it means), **Known** (kept and here) and **Offline** (kept, not here, folded as the tree folds it, decision 096).
   Each device is a line (`DeviceFold`): its title, its driver's words and its first three roles, what it plays or holds now and when it was read, the loaded setup it is in or that misses it, and one action (Add, or its page's first primary action, Read) with the rest of its actions under ⋯.
   Lines or Cards, every card open, one switch in the view's head kept in this browser (156's rule 6).
   - **Open, a kept device** says what it says at a glance cell by cell, its tools as rows each tagged by its tier (Use, Edit, Manage: decision 156), and one line of the port it speaks by, its firmware (Say…), how much of its driver it can do and its page.
   - **A new one** says what adding it means, its ports by their roles, and **Not mine**, so a port is not offered again (kept in this browser, offered again from the view's foot); one no driver knows offers **Add and probe it**.
   - **An offline one** says when it was last seen here (kept in this browser on every scan and as the tab goes) and whether the loaded setup expects it.
     The MIDI templates' cell is gone from the view: the templates are a tool's row (Edit › MIDI).
     A device's own page keeps `DeviceCard`, without its head (the page's head is its head).
3. **What a subject says at a glance is declared** (`Glance`, `glanceOf`, `Provider.glances`): a provider declares cells for a subject, each a label, a value, a line under it, a link, a tone and whether its line says it too; one that `replaces` another stands in for it, as blocks do (decision 037).
   The app's own: a device's slots as last read and the setups it is in; the samplers': how many sounds and how many the library keeps; the Circuit Tracks': what each synth plays, by its working memory or what it was last read holding.
   `Block.compact` is gone: a block is its page's, a glance is its line's and its card's.
4. **The probe as a plan, its steps and its findings** ([before a run](158/probe-plan.png), [what it found](158/probe-found.png)):
   - **Its plan** is a `Fold`: a line of what will run (as what, its parts, its channel, its programs, its CCs, its note) with how many steps, how long and what it listens on, or what stands in the way; open, its fields and its parts as pressed chips. It folds once a run starts.
   - **Its steps** (`src/ui/Steps.svelte`): Probe, Capture and Verify in a row, each saying what it does or did, the next one's button primary, a done one's Again, a later one greyed with why in its title; Stop and where a run is at its row's foot.
   - **What it found** is a `Fold` a tier, its verdict and its gist (its first line that wants a look, else its first) on the line, one that wants a look open; the CC table under Interplay; **Latency** a line with its own Keep.
   - **What a capture would change** is a line with its count, opened into the `Delta`.
   - **Its roles are said on the device's Overview**, under its roles' cards (`SayRoles`): "Say its roles…" opens a popover of every role, the driver's and the probe's ticked and fixed, the person's word a tick (decision 102's `roles:`); the head's chips show them as before, and the probe keeps only the role it probes as. (The head was tried first: its line cuts what overflows it, so a popover there is clipped.)

## Shared, beyond this round

`Fold` is the shape 156's rule 7 asks of a table's row, and `Steps` the shape of any run done in order; both were carried to the views that hand-drew them, each with its own e2e run (the owner, 2026-12-13: "go ahead with that"; pictures at a tablet held sideways in [158/](158/)):

- **A setup's Table** ([open](158/setup-table.png)): each device of it a `Fold`, its picture, its title and first three roles, its routes (a failed one said) and settings counted, and a pill of how it stands (here, away, left out); open, its routes and settings as its sub-page draws them. Its own grid of fixed columns is gone, so the title no longer wraps beside the context pane.
- **Checks** ([evaluated](158/checks-evaluate.png), [captured](158/checks-capture.png)): its three modes are `Steps`, each one's name showing it (the one shown marked) and its button doing it: **Evaluate all** (new: every evaluation in tier order, running on past one that warns, said in a line), **Review** (Capture shows what each keeps) and **Verify all** (as before, stopping at the first that warns). Each tier is a `Fold`, its verdict and its gist (its first check that wants a look, else how many ran) on its line, open where it wants a look or holds the row chosen; Capture's one grouped table became the same tiers.
- **Soundcheck** ([what it found](158/soundcheck-found.png)): as the probe, its plan a `Fold` (a line of the voice, its notes, how long and where it is heard; open, its fields), **Play** and **Keep** as `Steps` (the crate's title at their foot), and what it heard a `Fold` with its verdict and first finding on its line, its notes' table inside.
- **Drivers** ([the devices view's side pane](158/drivers.png)): each driver a `Fold`, its maker beside its name and how much of it is built, opened onto its capabilities, where it was a bare `<details>`.

`Steps` gained what Checks needs: a step's button may say what it does (`act`: Evaluate all), and where the steps are also what a view shows (`current`, `onshow`) each one's name shows it; a step wraps its button under its name when its room is short.
A `Fold`'s facts keep their room (up to 45 % of the line) before the word on what it is, which goes first. How it stands gives way after them: a long line of words there is cut, its whole in its title.

**The device probe by default only where nothing documents the device** (the owner, 2026-12-13: "probes as 'default operations' only on unknown devices. known drivers disable probing by default, not in evaluate all, etc. still available in manage as tool on demand"):

- MIDI 1.0's line, every stock line's base, has a layer `probed` that gives `probing: { byDefault: true }` (`Driver.probing`, merged as `one`); a driver of its own puts `PROBED_ON_DEMAND` in its stock line's `replaces`, so the parent layer offers the probe and the device's layer configures it. Every known driver does (Circuit Tracks, EP-133, LiveTrak L6 and L6max, MS-70CDR, microcell, NTS-1); the generic MIDI device keeps it by default.
- On demand, a device's probe is left out of the checks until a profile of it is kept (then its rows are marked `onDemand` and Evaluate all passes them by), its page has no **Probe…** action, and **Manage › Probe** keeps it ([a known device's](158/probe-on-demand.png)).
- Checks' chosen check stands beside the tiers where there is room for both (46rem); narrower (a tablet with the side pane open), it opens under its row inside its tier ([under its row](158/checks-tablet.png)).

## Consequences

- The e2e runs that add a device find it as `article.cell-ui-fold.fresh` and press **Add to the library** (its name; its text is Add); the device probe's opens its plan and its findings before it reads them, and says the pedal's role from its page's Overview.
- A device's line asks every glance and action of it on each draw; the view lists a person's devices, a handful, so nothing is cached.
- "Last seen" and "Not mine" are this browser's, as the port a device speaks by is (decision 081); a library on another machine says neither.
