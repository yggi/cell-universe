# 109 · Checks, one page of declared checks; routes found drawn on the graph; the clock's run on it

**Date:** 2026-12-08 · **Status:** proposed (the owner, 2026-12-08: "midi clock and transport in the setup graph, next steps on checks and probes. audio wires and adding them automatically from an evaluation. an improved and unified page for check, working for evaluate, capture and verify. built with the declarative layout, providers for things that can be checked. a table of captures and everything clear and navigable. probably needs some thinking about workflows and mockups. use our own ui elements when possible, improve them if they have gaps, avoid rolling custom ones") · Builds on [034](034-the-shell-asks-providers-answer.md), [080](080-the-clock-followed-led-sent-and-kept-on-a-setup.md), [095](095-this-computer-leads-a-run-and-routes-midi-through-webmidis-matrix.md), [098](098-a-setup-checked-in-three-tiers-each-evaluated-captured-and-verified.md), [099](099-the-probe-maps-a-setups-routing-through-its-mixer.md), [101](101-a-device-probed-evaluated-captured-and-verified.md), [106](106-the-matrix-whole-keys-outputs-profiles-and-the-clock-heard-back.md) and [107](107-a-layout-set-and-the-shared-marks.md)

## Context

Checks (099) drew three tiers by hand, each its own buttons, the probe's options inline, the device probe on a page apart, the clock's hearing back on the setup's page and the soundcheck a link.
What each check had kept, and when, was said nowhere together, and Verify could only be run one check at a time.
The probe's proposed routes were a list under the probe; the graph never showed them, and nothing added them unless the person captured.
The clock's run (095) was in the MIDI tab only; the graph badged who leads and follows but couldn't start it.
The owner's word "transport" stays this project's **the clock** and **its run** (080, the hub's glossary).

## Workflows

Three ways a person comes to Checks, each one mode:

1. **Building a setup** (Evaluate, then Capture): plug in, evaluate tier by tier from the top (wires, what the computer hears, the routes probed, the clock, each device), read what each says, take the routes found (on the graph or under the probe), then capture each as what should be.
2. **Before a gig** (Verify): one button, Verify all, runs every check that has a capture, in tier order, and stops at the first that warns, naming it.
3. **Something changed** (one row): choose its row, evaluate it again, compare, capture again or forget the old capture.

## Decision

### 1. A check is declared by a provider

- `Provider.checks` (`src/app/contrib/types.ts`), as blocks and actions are (034): a check's tier, its label and what it does, the targets it runs on in a scope (the setup once, or each device), the modes it offers, each with its word, why it can't run now and what running does; how it stands (its result for the mode shown, whether it runs, how far, its error), what it kept and where, a way to forget it, and a component for its options and findings.
- `checksHere(scope)` lists every check and target by tier, then order; a scope is a setup and its page, or what is plugged in.
- The checks provider (`src/app/contrib/checks.ts`) declares what is built, on the stores that already run it:
  - **Connection**: devices and wires (048, 099), and what this computer hears (101 §1);
  - **Routing**: the probe (099);
  - **Clock**, a tier of its own between routing and sound (`TIERS`): where it goes and what stands in its way, read as it stands; the app's clock kept as the setup's; each follower that passes it on heard back (106);
  - **Device**: each device's profile (101), evaluated on its probe page, captured and verified from here;
  - **Sound**: the soundcheck (097), evaluate only until fingerprints (#145).

### 2. One page, three modes

```
Checks  of [Probed ▾]                                        [⋯]
Evaluate 7 │ Capture 2 │ Verify 5                    [Verify all]
Compare what is with what was kept …                ● All 5 verified
┌──────────────────────────────────────┐ ┌───────────────────────┐
│ CONNECTION ● clear                   │ │ AUDIO ROUTES ● warn [Verify]
│ ● Devices and wires  6 wires…  [Check]│ │ what it does · about 14 s
│ ● What this computer… opened… [Listen]│ │ ▓▓▓▓▓░░ CH 3 · 5 of 9 │
│ ROUTING ● warn                       │ │ • AUX 1 … a loop      │
│ ● Audio routes      AUX 1 …   [Probe] │ │ • Circuit Tracks on 1 │
│ CLOCK ● look                         │ │ KEPT 1 device heard … │
│ ● Who leads …       Nobody …         │ │ ☑ Set L6max's levels  │
│ DEVICE                               │ │ FOUND, NOT IN IT  2   │
│ ● Device profile · Circuit Tracks …  │ │ ┆ CT → L6max (input-1)┆│
└──────────────────────────────────────┘ └───────────────────────┘
```

- **Its head**: the setup checked, chosen in place (what is plugged in, or a setup page); the modes a tab row (`TabList`), each counting its rows or its captures; Verify all at its end in Verify, a progress `Meter` and Stop while it runs, its word after as a `Pill`.
- **Evaluate and Verify**: each tier a `Section` with its worst verdict, its rows a `Table`: a `Dot`, the check (and its device, a link), what it says first, and its one action for the mode, disabled with why where it can't run.
- **Capture**: one `Table` of every check that keeps something, grouped by tier: what it kept, when and where (the setup's page, this browser), Capture and Forget.
- **The row chosen** stands beside the list (`Split`, a column once narrow): what it does, about how long, why it can't run, its progress, its lines (`Says`), what it kept, and its own detail (the probe's mixer and scene, the routes found; the clock's followers heard back; a device's probe a link away).
- **The ui layer's `Table`** (`src/ui/Table.svelte`) is new: columns, rows and cells as the view draws them, a row chosen by a tap, Enter or the arrows, groups headed in place, scrolling sideways inside itself alone; the app's own tables move to it when next touched.

### 3. Routes found are drawn and added

- An evaluation's routes the setup lacks (`checks.found`): the routing probe's last, of this setup, and each device's kept profile's (`profileRoutes`: a cable from it into the input it was heard on, at that track's jack; none from an input that heard it on more than two tracks or on all, as a microphone does).
- Drawn on the setup's graph dashed in the accent, labelled `found`, and listed under it and in the probe's detail: Add all (one change, one Undo), Add one, or wave away (×, Dismiss); without a page, saved with what is plugged in as a new setup.
- **Added as found**, where the person ticks it on a setup's probe (kept in this browser, off by default): an evaluation's routes are written to the page as it ends, one change with an Undo. Off by default because a probe can mishear (099 §5), and the person sees each first.

### 4. The clock's run on the graph

- Over the graph's foot, while the setup names a clock: who leads; while this computer leads and the app runs on it, where the clock is, its tempo (`NumberField`), Start and Stop (`PlayButton`) and Continue; while a device leads, its clock as heard; otherwise Run the app on it.

### 5. Kept as before

- Where each check keeps its capture is unchanged: the setup's page (connection, the clock), this browser (the routing map, a device's profile); the map's and the profile's pages wait on the format (098 §4, 101 §4); they are pages since 110.
- A device's verify is the short probe its profile makes, whatever plan the probe page holds (101 §4; it had taken the page's whole plan).

## Why

- **Declared, not drawn**: a check added is one declaration, the page draws it like the rest, and Verify all runs it in its tier.
- **Modes as tabs, not three buttons a row**: a person is in one workflow at a time; each row offers the one action that workflow wants, and the table of captures is Capture's own view.
- **A table from the ui layer**: rows of a few fields were drawn by hand in each view; one table, chosen and moved along by keys alike, lifts to cell-ui.
- **Routes on the graph**: where wires are read, a found one is seen in place before it is added.
- **The run on the graph**: the clock is drawn there already; starting it where it is seen spares a trip to the MIDI tab.

## Consequences

- `tools/probe/e2e.mjs` drives the page: rows chosen, the probe run from the detail, the two routes found on the graph, captured in the Capture table, verified; `tools/clock/e2e.mjs` starts and stops the run from the graph.
- Next: the agent's tools on `checksHere` (one per mode); fingerprints and the sound tier's capture and verify (#145); Ready's loads and clock steps (098 §5) as checks; the map's and the profile's pages once their keys are agreed.
