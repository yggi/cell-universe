# 194 · A server in a container or an image

**Date:** 2026-12-22 · **Status:** accepted (the owner, 2026-12-22: "server runs nixos, but also provide a docker-style image that can run anywhere. go ahead") · Builds on [058](058-a-local-stack-and-silverbullet-as-a-repository.md) and [060](060-silverbullet-keeps-the-library-where-the-app-is-served-beside-it.md)

## Context

The owner wants the main library on a machine with no screen, in a NixOS container that is a host of their tailnet, the app served from it and installed on each device, several of them on one library.
Decision 060 already keeps a library in the SilverBullet space the app is served beside, and lets several browsers share it; what serves them is `tools/local/up.mjs`, a script run by hand from `nix-shell` that builds the app in its checkout and asks for an account at the terminal.

## Decision

1. **A NixOS module** (`nix/module.nix`, `services.cell-universe`): SilverBullet and Caddy as two hardened units of one user, on `127.0.0.1` alone; the first account from a file systemd hands over; `tailscale = true` serves them to the tailnet by HTTPS, tried again until the tailnet allows it.
   In a container it shares the host's network with Tailscale in userspace, so it is a machine of the tailnet of its own with no NAT and no device given to it.
2. **An image** (`nix/image.nix`) of the same parts with Tailscale inside, for x86_64 and arm64: user 1000, two volumes, no capability; joined to the tailnet where `TS_HOSTNAME` or `TS_AUTHKEY` says so, else a port for the person's own proxy.
   It is published to `ghcr.io/yggi/cell-universe` from `main` (`.github/workflows/server.yml`) once its end-to-end run and the module's test pass.
3. **One set of routes**: `tools/local/Caddyfile` is the local stack's, the module's and the image's, what differs handed in by the environment.
4. **The app built by Nix** (`nix/app.nix`) from `package-lock.json`'s own hashes, so no hash is kept by hand; nixpkgs pinned once for all of it (`nix/nixpkgs.nix`), a flake with no inputs handing it out.
5. **SilverBullet's sign-in is the only one**: no proxy's header is taken for a person.

## Why

- **Module and image from one source**: the module fits a NixOS machine's own logs, users and updates; the image is for everywhere else; both are the same Caddyfile and the same start of SilverBullet (`nix/space.nix`), so a fix reaches both.
- **Tailscale in userspace** asks nothing of the host: no `/dev/net/tun`, no `NET_ADMIN`, and a host on the tailnet already is not disturbed.
- **SilverBullet's own accounts** hold for a tailnet shared with others, and are what the app already asks for when signed out.

## Why not the others

- **A Dockerfile**: a second list of versions beside the pinned one, and nothing for NixOS.
- **The image run on NixOS too**: it works, but the machine's own logs, secrets and rollbacks stop at its edge.
- **The app downloaded prebuilt**: a hash to move at each change, and a release to make first.
- **nixpkgs' own SilverBullet module**: its package is 2.12.1 (decision 058).
- **A Tailscale sidecar**: two containers to keep together for what one does.

## Consequences

- [server.md](../server.md) says how to set each up, what a device does first and how a library moves in.
- The published image is private until the owner makes the package public once, in its settings on GitHub.
- Changes still reach a device by its next look, every 10 s while the app is in sight; saying them at once, and one device controlling another's session, are to come as a decision of their own.
- Run here: the image end to end in Docker and joined to a tailnet of Headscale's, the module in a virtual machine; HTTPS through Tailscale's own service and the arm64 image are not run yet.
