# 107 · A layout set and the shared marks: one spacing scale, six arrangements, the marks every view drew its own

**Date:** 2026-12-08 · **Status:** proposed (the owner, 2026-12-08: "do a similar round on the latest changes and on the remaining ui elements. code generalization, modularization, sharing and reuse. declarative layout system. usability tweaks and optimizations, ui beauty treatment. making good stuff better and preparing for lifting a coherent set to cell-ui") · Builds on [061](061-a-ui-layer-staged-for-cell-ui.md) and [092](092-the-editor-and-the-recorder-one-workbench.md)

## Context

A survey of the app's views at fb21cf8 found its layout written by hand each time: 363 gaps in about 24 values with no scale, 19 card grids with 13 minimum widths (13 of them running off a phone's side), six breakpoints for one idea (a phone), and `min-width: 0` written 110 times.
The same marks were drawn many ways: a pressed toggle in two looks across 16 files, a segmented choice hand-written 10 times, a chip in 9 files, a status dot in 5, a filled bar in 7, a Play that turns into Stop in about 20 places.
An audit of `src/ui/` as the library to lift found the same logic written several times inside it (a time's place on a rail, the keys along a row, a pointer followed to its release, a value held in bounds), ids drawn at random, and the app's global classes reaching into its components.

## Decision

1. **One spacing scale**: `--cell-ui-space-1` to `-6` (0.15, 0.25, 0.4, 0.6, 1 and 1.5rem: a hairline, tight, a control's, a group's, a section's, a page's), tokens with defaults and the app's mapping; `Space` (0 to 6) and `space()` in `src/ui/space.ts`.
2. **Six arrangements, each a class and a component** (`src/ui/layout.css`, imported once by the app): `cell-ui-stack` (a column), `cell-ui-row` (a row that wraps, centred), `cell-ui-grid` (cards as many to a line as fit, never narrower than `--lay-min` nor wider than the line), `cell-ui-split` (parts side by side by their shares, a column once one is under `--lay-min`), `cell-ui-pane` (scrolls inside itself, its scroll kept from the page) and `cell-ui-bar` (a start, a growing middle, an end kept right).
   A list carries the class and stays a list; `Stack`, `Row`, `Grid`, `Split`, `Pane` and `Bar` are the class as an element, with a `tag` where a list wants one; a child marked `data-grow` takes the room left.
   A use changes `--lay-gap`, `--lay-min` or `--lay-max`; the layout's own rules are under `:where()`, so a view's rule still wins.
3. **Narrow is 40rem (640 px)**: the one width below which a row stacks; a grid and a split wrap by their own least width, so they need no breakpoint and stack in a narrow pane as on a phone. The atlas keeps its own 560 px, a width of its canvas, not of the screen.
4. **The marks every view drew its own are the ui layer's**: `Segmented` (a choice of a few, the arrows moving along it), `Chip` (a tag, a filter pressed or not, a guess dashed), `Count` (a bubble, hot where it wants a look), `Dot` (a status, its tone `Tone`), `Meter` (a bar filled to a share, a progressbar where a task is under way), `Section` (a title in small capitals, a count or a word beside it, its actions at the right) and `PlayButton` (Play and Stop, or Record and Stop, as one button).
   Their looks are classes in `controls.css` (`cell-ui-count`, `cell-ui-chip`, `cell-ui-dot`, `cell-ui-caps`, `cell-ui-x`, `kbd`), so markup that can't be a component still draws them.
5. **One pressed look and one focus ring**: a button with `aria-pressed="true"` is outlined in the accent unless it draws its own, and anything focused from the keyboard shows the accent's ring (a field its border); a view keeps its own fill only where the fill means something (a mute's red, a take recording).
6. **One word for how a thing stands**: `Tone` (`off`, `on`, `ok`, `live`, `look`, `warn`) in `src/ui/tone.ts`, taken by the new marks; the older components keep theirs until they move.
7. **Shared helpers inside the layer**: `keys.ts` (`stepIndex` along a row, `nudgeOf` a focused mark), `pointer.ts` (`follow`: a pointer captured, moved and ended on release or cancel), `scale.ts` (`timeScale`, `niceTicks`) and `num.ts` (`clamp`, `signed`), used by the rails, the strip, the tabs, the segmented choice, a choice's menu, the splitter and the live flow.
8. **Library hygiene**: ids from `$props.id()`, never at random; no app class (`.label`) inside a component; a toast said once; a popover's focus moved into it; a choice's menu moved by its arrows; a workbench a region; an expandable peek inert; `Tabs` passing a tab row's `onselect` and `after` on.

## Why

- **A scale, not a number each time**: 24 gaps become 6 steps, so two views side by side space alike and the scale moves as one.
- **Classes first, components as sugar**: a list keeps its semantics, a component adds no wrapper where none is wanted, and the same rule serves markup the app can't wrap.
- **Wrapping by least width, not by breakpoints**: a grid or a split stacks where it lacks room, in the side pane or a sheet as on a phone, and no view keeps its own media query for it.
- **One mark one component**: a fix or a look lands once, and the set lifts to cell-ui whole.

## Why not

- **A layout component for everything**: a one-off flex row is clearer as two lines of CSS; label and value grids stay `KeyList` or a `dl`; an instrument's fixed grid (strips, a MIDI grid, a device's face) stays its own.
- **Container queries for the split**: wrapping by least width does the same with no container to declare.
- **Renaming every older component's state word to `Tone` now**: it is churn across the app for no change on screen; each moves when it is next touched.

## Consequences

- The app's views take the set where it is a like-for-like swap; local `.spacer`, `.chip`, `.dot`, `.seg` and pressed styles go.
- `tools/ui.test.ts` holds the new files as it holds the rest; `src/ui/helpers.test.ts` holds the helpers.
- What the layer still lacks before it lifts, kept as follow-ups: every word of the rails, the strip and the slice cards a prop; one name for selection and its callback across components; the sampler's components (rails, strip, slice cards) and the hull's scale, which may stay the app's.
