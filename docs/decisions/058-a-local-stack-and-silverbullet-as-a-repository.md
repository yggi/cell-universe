# 058 · A local stack, and SilverBullet as a repository

**Date:** 2026-12-06 · **Status:** accepted (the owner, 2026-12-06: "provide the local bridge with a shell.nix. it might also include a server for the app itself and a silverbullet instance serving the data folder, accessed as a repository in the app", and "check out if we can use the latest silverbullet (3.0.1) directly").

## Context

The app is a page on GitHub Pages; the library lives in its tab's OPFS, mirrored to a desktop folder (decision 015), and the agent's bridge is a Node script (decision 057).
The owner wants one local-first stack from one `shell.nix`: the bridge, a server for the app, and SilverBullet serving the library's folder, which the app reads as a repository (decision 040, cell-universe#37 rung 5), and which grows from this machine to the local network, a tailnet and the internet.
SilverBullet 3 (3.0.1, 2026-11-26) changed what a server is: single-space mode and its `SB_USER` and `SB_AUTH_TOKEN` are gone, a server always has accounts and spaces in its Dashboard, `silverbullet setup` provisions one without its wizard, a space may sit under a URL prefix on any folder, and its HTTP API is unchanged where the app reads it (`GET /.fs`, `GET /.fs/<path>` with `X-Sync-Mode: true`, a session cookie or an account's API token).
nixpkgs has SilverBullet 2.12.1, not 3.
SilverBullet answers no other origin (it sends no CORS headers).

## Decision

1. **`shell.nix`** gives Node 22, Caddy and SilverBullet 3.0.1: nixpkgs pinned to one release, SilverBullet's server taken from its own GitHub release, a static binary for Linux and macOS on x86_64 and arm64, each pinned by its hash.
2. **`node tools/local/up.mjs [library folder]`** starts the stack: the app built (`dist/`) and served by Caddy on `127.0.0.1:8133`, and SilverBullet on `127.0.0.1:8134` with one space, `library`, at `/sb` on the app's own origin, its folder the library's.
   The first run provisions SilverBullet with `silverbullet setup` (an admin account from `CELL_UNIVERSE_SB_ADMIN` or asked), its data in `~/.local/share/cell-universe/silverbullet`; the folder is remembered in `~/.config/cell-universe/local.json`.
3. **One origin**: the app reads the space with the person's own sign-in to SilverBullet in the same browser, the session cookie sent because `/sb` is on the app's origin, so no token is kept by the app and no CORS is needed.
4. **The `silverbullet` adapter, remote first** (`src/core/repositories/silverbullet.ts`, `src/web/silverbullet.ts`): a repository page's `address` is the space (`/sb`, or a full URL on the app's origin); its listing's Markdown files are read as the library reads a page and named under the repository's page, SilverBullet's `Library/`, dot folders and `universe.md` left out; read-only, every kind listed, since they are the person's; a link in the space names a page from the space's root.
   Pull, push and sync come next, with decision 015's plan and the API's conditional writes (`If-Match` on its `sha256` ETag).
5. **The space's revisions managed**: SilverBullet keeps a git history in the library folder's `.git`, committing about 30 s after changes go quiet; the mirror never lists a dot folder (decision 015), so it stays out of the tab.
6. **Further, by the site Caddy serves**: on this machine `http://localhost:8133` (a secure context, so OPFS and Web MIDI work); on a tailnet `tailscale serve --bg 8133` (HTTPS with Tailscale's certificate, nothing else changed); on the local network `--site https://box.local` (Caddy's own certificate, trusted once on each device); on the internet `--site music.example.com` (Let's Encrypt), SilverBullet's accounts guarding the space.
   The bridge stays on the machine where the agent runs; another origin of the app is named to it by `CELL_UNIVERSE_ORIGINS`.

## Why

- **SilverBullet 3 now, not 2.12.1 from nixpkgs**: the version a space is made with is the one it migrates from, and 3 drops single-space mode, so a stack made on 2 would be migrated at once; its API where the app reads it is the same.
- **One origin** turns SilverBullet's sign-in into the app's: nothing secret in the app, nothing for SilverBullet to allow.
- **Caddy** serves files, proxies and gets certificates in one small file, the same at home and on a server.
- **The folder stays the library's** (decision 005): SilverBullet serves it as it is, and the mirror, an editor or git see the same pages.

## Why not the others

- **SilverBullet 2.12.1 from nixpkgs**: built from source and in the binary cache, but legacy, and single-space mode is gone in 3.
- **Each on its own port, the app sending a token**: SilverBullet allows no other origin, and a token would live in the browser where a page can read it.
- **SilverBullet's own MCP endpoint (`/.mcp`) for the agent**: it reads and writes the space's notes, but the devices, Web MIDI and the app's questions are the tab's (decision 057); kept as a second way in for what is only notes.
- **A Node server for the app**: Caddy does it, and HTTPS, in one binary already in the shell.

## Consequences

- `nix-shell --run 'node tools/local/e2e.mjs'` (about 30 s, by hand; 2026-12-06: passes): a library folder served, SilverBullet provisioned by `up.mjs`, a stranger refused, the space added in the app and its pages read where they are, a crate's member found, a recording's file fetched once, drawn and read again from the home with the space cut off, a page changed in SilverBullet read again, a signed-out browser told to sign in.
- A space on another origin than the app's can't be read until SilverBullet allows other origins or the app is served beside it.
- A remote page's attachment is fetched from its space when first wanted (opened, heard, drawn, played as a score) and kept in the home's hidden `.remote/` by the space and the time the space last changed it, so it plays again with no network; read again, a space's kept files are let go (`src/app/page-file.ts`).
- Decision 060 makes the space beside the app the library's backend, and leaves a repository's space for other spaces of the server.
- The same folder may be the mirror on the desktop and the space on the server; adding the space on the desktop that mirrors it shows each page twice, so a space is added where the library isn't at home (the tablet, another machine), until sync makes the mirror the space's.
