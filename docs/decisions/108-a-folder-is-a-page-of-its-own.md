# 108 · A folder is a page of its own, its body what providers declare for a folder

**Date:** 2026-12-08 · **Status:** proposed (the owner, 2026-12-08: "we had a view for folders in the left sidebar previously, which seems to be gone or inaccessible, folder can in the sidebar can only fold/unfold, and do not link to their own page anymore. they should have one, with switchable atlas / tabular view (atlas if it's a folder of recordings). try to build it as a general folder handling mechanism, with providers for elements on the folder page.") · Builds on [005](005-the-library-is-a-folder-of-pages.md), [034](034-the-shell-asks-providers-answer.md), [037](037-a-page-is-its-blocks-a-driver-is-a-provider.md), [042](042-views-are-screens-and-the-app-has-a-face.md) and [103](103-recordings-on-an-atlas.md)

## Context

The library is a folder of pages (decision 005), and the tree groups a kind's pages by their folders, but a folder's row only folded and unfolded, and a crumb's folder only narrowed the tree.
A folder had no place of its own: nowhere to see what it holds, draw its recordings on an atlas, or hang what a provider might want to say about a folder.

## Decision

1. **A folder is a subject** (`{ type: 'folder', folder }` in `src/app/contrib/types.ts`), as a page, a tag or a view is (decision 034): a `Folder` (`src/app/folders.svelte.ts`) is its path, its last name, the pages kept in it, every page below it, and the folders in it with their counts and kinds, read from the pages' names, since a folder is nothing but where pages are kept.
2. **Its page is the Folders view at its path** (`#/folders/recordings/seed/drums`, decision 042's screen `FolderView`): its head says what it holds (its kinds, how many pages and folders, their length), its body is every block providers declare `on: 'folder'` (decision 037), and its actions and drops are asked of the folder as a page's are of the page. `#/folders` alone is the library's top; a path with nothing in it says so.
3. **The folders provider** (`src/app/contrib/folders.ts`) declares its first blocks and actions: the folders in it as links, each with its kinds, its count and its recordings in miniature on the atlas; its pages, those kept in it or (a tick away, kept in this browser) with those below it, on an atlas when they are mostly recordings and in a table with their kinds' columns otherwise, either a tap away, the choice kept for all folders; Up; and narrowing the tree to it.
   A folder that keeps nothing itself shows what is below it.
4. **Every folder a link**: a folder's row in the tree opens its page and unfolds (its chevron still only folds), and is chosen while it is open; a page's crumbs and a folder's own crumbs lead to each folder's page; a table grouped by folder links each group to its folder.

## Why

- **A subject, not a view of its own making**: what the shell already asks of a page (its blocks, its actions, what it takes) it asks of a folder, so a provider adds to a folder's page as it adds to a page's, and nothing in the shell names what a folder shows.
- **Read from the names, not kept**: a folder is where pages are, so it can't disagree with them; there is nothing to write and nothing to migrate.
- **The atlas where the pages are recordings**: decision 103's lens, chosen by what the folder holds rather than by its kind.

## Consequences

- `tools/folders/e2e.mjs` runs a folder's page end to end (with the atlas's rubber band).
- A folder's page holds no frontmatter of its own; a note about a folder, a cover, or a folder's own query would need one, and are left until wanted.
