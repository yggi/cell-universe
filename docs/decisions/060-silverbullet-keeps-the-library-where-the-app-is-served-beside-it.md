# 060 · SilverBullet keeps the library where the app is served beside it

**Date:** 2026-12-06 · **Status:** accepted (the owner, 2026-12-06: "on a local instance, we go through the local silverbullet, not the folder … only when running it purely as a website … we fall back to the folder-repository", then, of the three amendments below, "solid plan. go ahead as proposed").

## Context

Decision 058 served the app and a SilverBullet 3 space on one origin, the space the library's folder, but the app still kept its library in the browser's storage (OPFS) and read the space only as a repository beside it.
The owner wants the space to be the library wherever the app is served beside one: locally, on a personal server behind Tailscale or Caddy, or reached from a laptop's own stack; another space stays a repository of its own; GitHub Pages and a PWA with no such server keep the folder and its mirror.
SilverBullet 3.0.1's HTTP API (`docs/Integrations/HTTP API.md` at its tag, read; and run here): `GET /.fs` lists every file with `lastModified`, a `PUT` answers with `X-Last-Modified` equal to what the listing then says, `DELETE` removes, writes may be conditional (`If-Match` on a `sha256` ETag), `/.search/query` searches (words, phrases, meaning), `/.revisions/` keeps history; queries over its index need its Runtime API, a headless Chrome per user on the server, marked experimental.
It answers no other origin, and its session cookie is `SameSite=Lax`.

## Decision

1. **The server declares the backend**: the local stack answers `/backend.json` with `{"silverbullet": "/sb"}`; the app asks for it beside itself as it opens, and a server with none (GitHub Pages, any file server) leaves the library at home with its mirror.
2. **The space is the library; this browser keeps a working copy** (`src/web/backend.ts`): decision 015's plan with the space as the other side (`spaceSide`, a file's token its `lastModified`), on opening, a second after a change here settles, and every 10 s while the app is in sight; its record in the home's `.sync/backend.json`. A folder can't mirror the library meanwhile.
3. **Pages come home whole; attachments stay in the space until wanted** (`Laziness` in `src/core/sync/mirror.ts`): an attachment new or changed there is held at home by a token `lazy:` and the space's, listed while a page still names it and deleted from the space when none does; the library reads it as beside its page, and reading it (the store's `fallback`) fetches it once and keeps it in `.remote/` by the space and that version, so it plays again with no network.
4. **More than 10 deletions at home in one sync are shown first**; fewer go as they come, since the app's Undo and SilverBullet's revisions both keep what went.
5. **Our queries stay ours**, run over the pages at home, offline and at once; SilverBullet's search and revisions are its to offer next, its Lua queries not leaned on.
6. **Another space is a repository**: made in SilverBullet's Dashboard at `/spaces/<name>` (Caddy passes `/spaces/*` and SilverBullet's own `/.*` paths through), added under Repositories; the backend's own space is refused there.
7. **Another machine's stack as the backend**: `node tools/local/up.mjs --backend https://home.example.ts.net` runs no SilverBullet and passes `/sb` through to that stack's, so the app stays on one origin with the space and signs in through it.
8. **The agent's bridge stays in every mode**: it never needed SilverBullet (decision 057).

## Why

- **A working copy, not a window**: SilverBullet's own client keeps one (pages synced to the browser, documents fetched on demand); the app's audio, its workers and its lists need bytes and pages at hand, and it works offline.
- **The origin chooses**: SilverBullet allows no other origin and its cookie isn't sent from one, so the only space the app can keep its library in is one on its own origin; a setting naming another would never work.
- **Lazy attachments**: a tablet holds the pages of a library of thousands of recordings and fetches only what is heard.

## Why not the others

- **The app reading and writing the space on every action, no copy**: every list a round trip, nothing offline, and audio fetched again each time.
- **SilverBullet's Runtime API for queries**: a headless Chrome per user on the server, experimental, and a second query language beside decision 035's.
- **A token in the browser to reach a space on another origin**: SilverBullet still sends no CORS headers, and a token in the browser is one a page can read (decision 058).

## Consequences

- `nix-shell --run 'node tools/local/e2e.mjs'` (about 30 s, by hand; 2026-12-06: passes): the backend declared and kept, a recording's page synced home and its file fetched once when opened, a setting changed in one browser reaching the folder and another browser, a page changed in SilverBullet reaching the open app, another space read as a repository and the backend's refused, a signed-out sync said, a `--backend` stack keeping its library in the first one's space.
- A write to the space between its listing and the sync's `PUT` is refused, not overwritten, and the kept files in `.remote/` are held to 500 MiB ([decision 083](083-the-space-written-as-listed-its-kept-files-bound-a-library-moved-whole.md)).
- Each origin has its own browser storage: the stack's address starts empty and fills from the space; a library kept only in GitHub Pages' storage comes to the space as one archive (decision 083) or by its mirror's folder being the space's.
