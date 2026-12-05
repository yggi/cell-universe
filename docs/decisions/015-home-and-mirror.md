# 015 · The home and its mirror: the library lives in the browser's storage, a desktop folder mirrors it both ways, a page changed on both sides merged key by key

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05: "go ahead, open the PR and start on OPFS", on the roadmap's "OPFS as home, a desktop folder as mirror", decisions 002 and 005).

## Context

Until now the person chose where the library lived: the browser's storage (OPFS) or a folder on the desktop, one or the other.
Decision 002 made sync core ("the library's home is OPFS, which every Chromium has, and a desktop folder is a mirror"), and decision 005 made a remote a narrow interface (list, get and put by path, with an etag), with blobs never conflicting and only frontmatter merged.

## Decision

- **The home is OPFS, always**, opened with the page and needing no permission; the browser is asked to keep it (`navigator.storage.persist()`), with a button, and what it uses is shown.
- **A folder the person picks is the mirror**, its handle kept in IndexedDB so it is offered again after a reload, its permission asked for again with a click when the browser has dropped it.
- **A side is an interface** (`Side`: list with a change token, get, put, remove; `src/core/sync/mirror.ts`), so OPFS, a folder and later SilverBullet's API are adapters; a directory's token is a file's size and modification time.
- **The plan is pure**, path by path, against the state of the last sync (both sides' tokens, and a page's text as the base of a merge), kept at home in `.sync/mirror.json`:
  - one side changed it: it is copied to the other;
  - one side deleted it and the other didn't change it: it is deleted there; **a change wins over a deletion**;
  - both changed it to the same bytes: nothing moves;
  - **a page changed on both sides is merged**: each frontmatter key, and the prose as a whole, from the side that changed it; a key or the prose changed on both sides differently is a conflict;
  - **any other file changed on both sides is a conflict**: recordings and attachments are replaced, never merged.
- **A conflict is left as it is on both sides**, named with why, and found again at every sync until a person edits one side.
- **Two guards**: a side that lists nothing while the state remembers files is refused (an unplugged drive empties nothing), and a plan that deletes is shown to the person before it runs.
- **What starts with a dot is never synced**: `.sync/`, the renditions' cache `.renditions/`, a tool's own (`.obsidian/`).
- **A folder that is a library already comes home**: a home never synced, holding only the library page the app wrote for it, gives way to the folder's.

## Why

- One home on every device keeps the app the same on the desktop and the tablet; the folder is what the desktop adds (SilverBullet, git, a backup), not a second kind of library.
- Merging by key is the smallest merge that keeps two edits of different keys (a title here, tags in SilverBullet) and refuses to guess on the same key; the frontmatter is the record, the attachments are content-addressed.
- Tokens from the file system cost no hashing of large recordings; bytes are compared only for a path both sides changed.

## Consequences

- The welcome's choice between the browser and a folder goes; a library kept in a folder before is brought home by mirroring that folder.
- A merged page is written in the frontmatter's canonical form, which may reformat lines a person wrote by hand.
- SilverBullet's HTTP API as a second remote is an adapter of `Side`, tested against a pinned version (decision 005).
