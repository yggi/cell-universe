# 042 · Views are declared screens, and the app has a face of its own

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "check if it's solid and goes with the grain of the declarative ui. go ahead with a beautification round. glyphs/icons, typography, smart css layouts, smart default widgets").

## Context

After decisions 034 to 038 everything drawn for a subject was declared except the views themselves: `App.svelte` chose a view's component in a chain of its own, and the tree knew Cells by hand.
Decision 039's cells page, and decision 041's editor after it, drew their own buttons beside the page's declared actions, so a cells page had two rows of things to do.
The app drew its glyphs as Unicode characters (☰ ✕ ▶ ⋯ ⇣), which each font drew differently, its type from whatever the system had, and its controls as each browser draws them.

## Decision

**A view is a declared screen** (`Screen` in `src/app/contrib/types.ts`, `src/app/contrib/screens.ts`): the component a view draws, its props, whether it reads its address's page itself (`owns`) or is drawn before the library opens (`early`), and which pages it lists under its head in the tree (`holds`, with an `icon`).
The shell asks `screenOf(view)` and the tree `holdingScreens()`; a provider adds a view as it adds an action (cells' in `src/app/contrib/cells.ts`).

**A cells page's things to do are page actions**: hear, stop, render and its neighbours in Cells, declared by cells' provider and offered on a remote repository's page too (they change nothing in it); the panel keeps only what belongs to its text being edited (decision 041): hear as edited, save and revert, shown while it differs from the page.

**Icons are one set** (`src/app/icons.ts`, `src/app/Icon.svelte`): strokes on a 24-unit grid in the text's colour, named, so an action declares `icon: 'play'` and a typo fails the typecheck.

**Type is bundled**: IBM Plex Sans and JetBrains Mono as variable fonts from `@fontsource-variable`, a scale of five sizes as tokens (`--fs-xs` to `--fs-xl`) and a control height (`--ctl`, 44 px on a coarse pointer).

**Controls are the app's by default** (`src/ui/controls.css` since decision 060, from theme.css's tokens): a select with its chevron, a search field with its magnifier, a checkbox and a radio in the accent, a range filled to its value, a number field's figures right-aligned, a segmented control (`.seg`), a spinner (`.spinner`, a busy button's `aria-busy`); the few that need behaviour are widgets (`Slider`, `NumberField` with its steppers, `Spinner`, in `src/ui/` since decision 060).

**A table yields columns as it narrows**: a column declares `yields: 2 | 3` and a table's container query hides the third rank below 60 rem and the second below 44 rem.

**A page's prose is drawn** (`src/app/markdown.ts`, `src/app/Prose.svelte`): headings, paragraphs, lists, quotes, rules, fenced code, inline code, emphasis, wiki links (to the page, or marked missing) and links, read into data and drawn as the app's own type, never as raw HTML.

## Why not the others

- **An icon font or a library of icons**: a font draws a missing name as nothing and a library brings hundreds we don't use; fifty paths in one file are smaller and checked by the typechecker.
- **Fonts from a CDN**: the app works offline (decision 011), so its type ships with it.
- **A markdown library**: what SilverBullet writes is a small subset, and a renderer to HTML would need sanitising; blocks and runs as data need neither.

## Consequences

- The shell asks providers for its views, actions, sections, columns, blocks and takes; the icon set, the widgets and the theme's controls are ready to lift to cell-ui with them.
- Repositories (decision 040) arrive as a provider: their adapter's actions on a repository page, a screen if they need one, their pages under a head of their own by `holds`.
- `src/app/contrib/contrib.test.ts` holds every view's screen and a cells page's actions, `src/app/markdown.test.ts` what prose reads as; nothing about the library's files changes; nothing is written to a device (decision 004).
