# 039 · The person's cells pages, read, filed, searched and rendered by cells in a worker

**Date:** 2026-12-06 · **Status:** proposed (the roadmap's Phase 1: "The user's cells fragments and pieces stored and managed as pages, searched through cells' repository"; the owner, 2026-12-06: "go ahead with the roadmap. take big steps again").

## Context

Decision 003 makes a cells item a fragment file read by `@yggi/cells`, and decision 008 keeps the person's fragments and pieces here, as pages, with cells doing the computing (query, fit, learn) at a tag.
Until now a cells page was kept and named, and nothing read it.
cells v0.34.0 offers what a library needs: `readFragment` and `readPiece`, a learned layer of filed fragments its catalogue lists beside the seed, a repository that finds a fragment's neighbours in style space, `audition` to hear a fragment alone, and a renderer.
Reading its seed of some 240 fragments and rendering a piece take tens to hundreds of milliseconds, too long for the page's thread.

## Decision

**Imported as cells writes them.** Import's Cells section takes `.md` and `.cells` files: a Markdown fragment or piece kept byte for byte once cells reads it, a bare `.cells` text made a piece by cells' `writePiece`, titled by its file's name; each becomes `cells/<slug>.md`, and a file cells can't read (no cells block, or cells' problems with their lines) is refused and named.

**Read by cells, never here** (`src/core/cells/cells.ts`, pure): a page whose frontmatter has an `id` is a fragment, read with the seed's style names so it may name `&synthPop` as the seed's do; any other is a piece.
The person's fragments are filed as cells' learned layer; one whose id is a seed fragment's or another page's is left out and named, since cells refuses such a layer.

**A fragment's facet is its folder's**, as cells' own `fragments/<folder>/` give theirs: a page under `cells/bass/` is a bass line, the table of folders read off cells' catalogue (the seed's paths and their facets) rather than written again here.
A fragment with none is measured over every facet and finds a cadence as near as a bass line, so the Cells view offers to file it under one, a move with its links and an Undo (decision 026).

**The Cells view** (`#/cells`, under Transform) lists every fragment cells knows, theirs marked, filtered by source and facet; one opened shows its signature, its facets, what it takes from, its place in style space with the presets nearest it, its eight neighbours by cells' repository, and its text.
The person's pieces are listed above it.
A fragment is heard alone in cells' host and a piece from its start, for 8 s; either is rendered by cells into a recording page under `recordings/rendered/`, tagged `rendered` and `cells`, its source the page it came from, for up to 30 s where the piece doesn't end.
A cells page's own block reads it, hears it, renders it, and opens it in the view.
In the shell (decision 034), all of it is one provider (`src/app/contrib/cells.ts`): the view's actions and its line in the context, and the page's block, which `replaces` the line that only named a cells page (decision 037).

**All of it in one worker** (`src/web/cells/cells.worker.ts`), made when first asked; `@yggi/cells` is imported only there, so the main chunk carries none of it, and Vite pre-bundles it so a cold dev server doesn't reload the page when the worker first loads.
Nothing is written but the pages imported, moved and rendered, so the library's format is unchanged.

## Why not the others

- **Reading cells pages on the page's thread**: the seed's catalogue and a render stall frames (a long task of hundreds of milliseconds).
- **Re-parsing frontmatter or the language here**: decision 003 forbids it; the one regular expression left tells a fragment from a piece by an `id` line, as format.md does.
- **A facet in the page's frontmatter**: cells reads a fragment's association from its declarations and refuses one written twice; the folder is how cells itself says it.
- **Editing or playing a piece here**: Cell studio's (decision 003); hearing a few seconds and rendering to a sample are the library's.

## Consequences

- `node tools/cells/e2e.mjs` imports a fragment of the person's, a piece, a bare `.cells` text and a prose file (refused), files the fragment under bass, checks cells' root bass is its nearest and no other facet's fragment is among them, hears it, renders the piece into a recording, and opens a piece's page, with no long task over 50 ms while cells reads, files, finds or renders (2026-12-06, headless Chromium: 0 long tasks; the first hearing, which also starts the page's AudioContext, is left out of the measure).
- The build's main chunk holds no cells; the worker is 952 kB, loaded when the Cells view or a cells page first asks.
- cells' `FOLDER_FACETS` isn't exported from `@yggi/cells/repository`; reading the table off the catalogue gives the folders the seed uses, which are the ones a person would file under.
- Fragments as instruments (the signature as a control surface) and rendering one into a sample at a device's rate are the next rungs of Phase 1.
