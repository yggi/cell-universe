# 034 · The shell asks, providers answer: relations derived in core, actions and sections declared for a subject

**Date:** 2026-12-06 · **Status:** proposed (the owner, 2026-12-06: "generalize, remove clutter, make it consistent and generic, less special cases (e.g. devices)"; "a declarative system in the shape of 'this component provides 2 actions for this context' - 'all actions for the current context go here' than hand- and hardwiring things"; "stay close to silverbullet philosophy and relational architecture when in doubt").

## Context

After decision 032 the app's actions stood in three places each (the context's Do block, the views' bars, Home), every view drew its own head, and the context pane was one file that knew every kind.
A device was a special case in the tree, the trail, its page and its context: what it held was computed by a helper only the device knew.
SilverBullet's answer to the same shape is an index of objects and links that queries read, and plugs that declare commands and widgets in a manifest; the app had neither.

## Decision

**Relations are derived in core** (`src/core/library/relations.ts`, pure): every page's written links keyed as written (`members`, `slots`, `device`, `source`), its body's wiki links as `mentions`, and edges rules derive from what pages say of themselves (`for`: a bundle laid out `circuit-tracks/…` is for each device of driver `circuit-tracks`; an instrument for an engine a device's driver hosts is for that device).
Derived edges are never written to a page, as SilverBullet's index is never written to its pages.

**How a key is shown is the app's** (`src/app/relations.svelte.ts`): a name each way, whether a page holds the pages at the other end (a crate its members, a device the snapshots read from it), and whether a key gives a page its owner (`device`: a snapshot is shown under its device, and its trail runs through it).
The tree's branches, the trail's owner and a page's Related block at its foot (SilverBullet's linked mentions) ask only this.

**Subjects and providers** (`src/app/contrib/`): a subject is where the person is: the library, a view, a page, a tag (`here.svelte.ts`).
A provider declares actions (`on` a subject type, `when`, the `views` a library action is offered in, a `rank`: primary, shown or more, `danger`, `key`) and sections of the context (`on`, `when`, `views`, `order`, a component or a few lines of text).
The shell asks: `actionsHere` for the view's head (`ViewHead`, `ActionBar`: primary filled and first, the rest behind ⋯, the dangerous last), `actionsAnywhere` for the palette (what is here, then every library action), `sectionsHere` for the context pane, which steps aside when nothing applies.
A library action that names no view is the palette's only; no provider names a slot.

**Every view has one head**: its title, its label beside it, the actions for where the person is, and a line of what it is; the repeated buttons are gone from Home, the kind views' bars, the Devices view, a tag's view and a bundle's view.

**The trail's folders narrow the tree** (`find.svelte.ts`): a click on a folder filters the tree to it, shown as a pill with the rest.

## Why not the others

- **Manifests as data (SilverBullet's plug YAML)**: an action runs code; a typed object in a module is the manifest with its code beside it. The declarations stay data-shaped (id, on, when, rank) so the step is short if a manifest is wanted.
- **Relations written into pages once found**: a rule that changes would need a migration, and the page would carry what the owner never said.
- **Slots named by providers**: the shell could not rearrange without touching every provider; a rank is all a provider needs to say.

## Consequences

- Next, in order: a view as a query and a presentation (kind views, a tag's pages, a crate's members as one table; saved views as library pages with a query); a selection as a subject (the three bulk bars deleted); a driver as a provider (renderers chosen by `when`, its sections, actions and relation rule; `DRIVER_VIEWS` and `DevicePanel` folded in); drops declared as what a target takes.
- `TreeView` and `Resizer` are generic and may be lifted to cell-ui; the registry and `ActionBar` after the next two steps settle them.
- `src/core/library/relations.test.ts` holds the edges, `src/app/contrib/contrib.test.ts` where each action and section stands; nothing about the library's files changes; nothing is written to a device (decision 004).
