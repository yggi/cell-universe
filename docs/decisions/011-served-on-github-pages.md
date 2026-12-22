# 011 · Served on GitHub Pages, offline after the first visit

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05, asked whether the app can be served on GitHub Pages)

## Context

cell-universe is a static app with no server: the library lives in the browser's storage (OPFS) or a folder the person picks, and every computation is in the page (decisions 002 and 005).
What it needs from a host is HTTPS, which OPFS, the File System Access API, Web MIDI and a service worker all require.
The repository is public, so GitHub Pages and the Actions minutes that build it cost nothing.
The field surface is a tablet that may have no network (decision 002).

## Decision

- **GitHub Pages, from `main`**: `.github/workflows/pages.yml` builds with `npm run build` and deploys on each push to `main` and by hand; Vite builds with relative paths (`base: './'`), so the app runs at `https://yggi.github.io/cell-universe/` or any folder.
- **Offline after the first visit**: a service worker (`public/sw.js`) keeps the page and every file it names when installed, then answers from the network first and from what it kept when there is none. It holds only the app, never the library: what else the origin serves (a SilverBullet space beside the app, decision 060) goes to the network untouched.
- **Installable**: a web manifest and icons, so Chrome on the tablet can add it to the home screen.
- Pull requests are not deployed; a branch is tried with `npm run dev` or `npm run build` and a local server.

## Consequences

- The owner turns it on once: Settings → Pages → Source: GitHub Actions.
- Each origin has its own storage: a library in the browser's storage at `yggi.github.io` is not the one at `localhost`; a folder library is the same anywhere.
- Every user of the page shares nothing: no account, no server, no telemetry.
