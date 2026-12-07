# 089 · Grey, a chromatic hairline, and the home a control room

**Date:** 2026-12-07 · **Status:** proposed · Builds on [017](017-three-panes-and-a-dark-instrument.md), [034](034-the-shell-asks-providers-answer.md), [035](035-a-view-is-a-query-and-a-table.md), [044](044-views-are-pages-and-a-repository-lists-its-own.md), [048](048-setups.md), [057](057-an-agent-reaches-the-app-through-a-bridge.md), [061](061-a-ui-layer-staged-for-cell-ui.md), [062](062-one-history-of-the-librarys-changes.md), [076](076-the-side-pane-is-four-tabs-of-the-bars-icons.md) and [085](085-a-devices-look-and-the-app-at-a-glance.md); amends 017's accent and 085's colours

## Context

The home (decision 017) was a list of counts, devices, setups and what came in last; the setup's graph, the one picture of how the studio stands, was a view away.
The owner asked for the home rebuilt around the current setup as its hero, "a central overview and command surface for devices and entrypoint for library and actions", on one screen with no scroll, its strongest inspiration "the control room of a power plant", its voices Dieter Rams, Otl Aicher, Buckminster Fuller and Kai Krause: "do more with less".
Then: "drop green online lights app-wide. online is solid, offline is greyed-out. use amber consistently for 'look'", and for the accent "the signature chromatic rainbow, gradient on a hairline. steady, rotating, pulsing, throbbing. dark, bright, greyed-out. morphing to red/amber/green for warn/look/clear"; the home "an editable page, in a subfolder"; and at the go, "keep it classy and professional. chromatic rainbow is a very strong visual, don't overdo it".
A control room's displays are drawn grey while the plant runs as it should, colour kept for what is abnormal (ISA-101's high-performance HMI): an annunciator of fixed windows, a mimic of the plant, a few large gauges.

## Decision

1. **Grey is normal.** The accent is neutral (`--accent` the text's colour): what is chosen, on or online is drawn solid, what is not there greyed (a device's icon in grayscale), and nothing is green for being online, a wire for being checked, or a tab for all being well.
2. **Colour is a verdict**, its hues the hub's pitch-colour contract's: red (C) warns and stays until fixed, amber (`--look`, about D♯) asks to be looked at and pulses until acknowledged, green (F) says clear for a moment and goes (a toast, a lamp cleared, a safe New).
3. **The one accent is the chromatic hairline** (`src/ui/Hairline.svelte`, `--spectrum`): the twelve pitch classes as the contract hues them, on a line two pixels thin, under what is chosen or current (the side tab showing, the setup shown, the device chosen), turning while the app works with no number to show, throbbing on the clock's beat while it runs, steady while something plays; dark at rest, bright now, greyed where it can't; a verdict gathers it on one hue. The bar carries it only while something works or plays, and the mark is the spectrum in a square. A key or pad lit on a device's icon takes its note's pitch colour.
4. **A page's fenced blocks are declared by providers** (`Provider.fences`): ` ```query ` (decision 035) moves onto the mechanism, beside ` ```setup ` (a setup as a mimic), ` ```lamps ` (the annunciator), ` ```journal ` (changes and additions by time) and ` ```gauges `; the words after a fence's name are its arguments (`area=mimic`), cut in core (`src/core/library/fences.ts`).
5. **A page may name a layout** in its frontmatter (`layout:`, declared by providers as CSS grid areas, `Provider.layouts`), each block placed by its `area=`; on a narrow screen the areas stack in the layout's order. `control-room` places the mimic large, the annunciator and the journal beside it and the gauges along the foot.
6. **How things stand is lamps** (`Provider.lamps`, `src/app/contrib/status.ts`): each a word, a reading, a state (off, normal, working, live, look, warn) and a sentence; the annunciator and the gauges draw them (`src/ui/Lamp.svelte`, `src/ui/Gauge.svelte`), the system tab's icon takes its colour from them, and the agent reads them with `status_read`.
7. **The home is a page**, `views/screens/home.md`, written with the views' pages on a library's first opening and on Edit the home where it is gone, then the person's; where it is gone the home is drawn as first written. A screen declared `full` fills the view and scrolls only inside its parts.
8. **The mimic** (`src/app/setups/Mimic.svelte`) draws a setup's devices as plates with their icons, each USB cable dropping square to a bus bar that is this computer's, a route run square through the gaps, a wire by its state (checked solid, not yet dashed, failed red, absent dotted), the hairline's colour moving along it only while a signal does (a check, the clock); a device of the setup not here greyed in an amber frame; a plate chosen brings its actions into a strip below, as its providers declare them. The graph to edit stays on the setup's page (decision 051).

## Why

- **Grey makes the abnormal loud**: where everything is coloured, nothing is; the owner's eye should go to what needs it, as an operator's does.
- **One accent, used sparingly**: the spectrum is the family's signature (the pitch-colour contract), strong enough that a hairline of it is enough, and it says the same thing wherever it is (chosen, working, live).
- **The verdicts on the wheel** keep the app's colours one system with its pitches, so a red is a C wherever it appears.
- **Blocks declared by providers** make the home one page among the person's, with the grain of SilverBullet's fences and of decision 034's providers: a new block or layout is a declaration, not a view.
- **Lamps declared once** feed every place that says how things stand, so the annunciator, the bar, the system tab and the agent never disagree.

## Consequences

- The old home's counts by kind are the tree's; its health section is the annunciator's Problems lamp and the system tab's.
- A screen other than the home (a gig's) is a page in `views/screens/` with a layout; showing it as a view of its own is left until one is wanted.
- The words lamp, gauge, mimic, journal, hairline and screen are to be written in the hub's glossary (the charter's rule 11), a follow-up there.
- `tools/home/e2e.mjs` holds the home on one screen, nothing green but a toast, its wires checked from the mimic, its page edited and followed, and a phone's stack.
