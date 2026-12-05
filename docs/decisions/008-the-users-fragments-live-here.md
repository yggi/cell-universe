# 008 · The user's fragments and pieces live here; cells computes

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05: "for the repository, we go lean, option 1: universe as the user-storage and management for custom fragments and pieces")

## Context

cells' repository (`@yggi/cells/repository`, read at yggi/cells 0db98db) finds fragments by style, fits them, learns and recognises; it is stateless by design, its learned layer plain data a frontend hands each query, never stored (cells decision 048), and its fit compiles with the language (047).
Three routes were weighed ([../questions.md](../questions.md#the-repository)): cell-universe as the store; the seed library moved here; the repository moved out of cells.

## Decision

- **cell-universe stores and manages the user's own cells files**: the fragments and pieces a person writes or a jam files, with their tags, their provenance and their sync, as pages of the library ([005](005-the-library-is-a-folder-of-pages.md)).
- **cells computes**: query, fit, learn and recognise stay in cells, called at a tag, the user's files handed in as the layer cells asks for.
- **The seed library stays cells'**: nothing moves out of cells.
- **A cells file is stored as cells writes it**: its frontmatter and its blocks as `readFragment` and `readPiece` read them; cell-universe adds no key cells would need to know.

## Consequences

- cells changes nothing for this; the first use of its repository from here is a frontend's, like Jambot's.
- Jambot could later keep what its jams learn in a library rather than its own store; that is Jambot's choice, by handshake.
- Moving the seed or the repository stays possible later, as its own decision.
