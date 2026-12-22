# A server of one's own

One machine keeps the library and serves the app; every other device opens the app from it, installs it, and holds a copy of the pages that syncs both ways ([decision 060](decisions/060-silverbullet-keeps-the-library-where-the-app-is-served-beside-it.md)).
The server is Caddy, the built app and SilverBullet 3 on one address, as a NixOS module or as an image for any container runtime ([decision 194](decisions/194-a-server-in-a-container-or-an-image.md)).
The local stack (`tools/local/up.mjs`) is the same thing on the computer one sits at.

The app needs HTTPS anywhere but on `localhost`: the browser gives MIDI, its storage and an installable app to a secure address alone.
Tailscale gives it, once **MagicDNS** and **HTTPS Certificates** are on in the [DNS page](https://login.tailscale.com/admin/dns) of its console; a certificate writes the machine's name in a public log, so choose a name that may be read.

## On NixOS, in a container

The container shares the host's network and joins the tailnet as a machine of its own, `universe`, with Tailscale in userspace, so it needs no NAT and no device from the host.
A host already on the tailnet keeps its own name beside it.

```nix
# flake.nix of the machine's configuration
inputs.cell-universe.url = "github:yggi/cell-universe";
```

```nix
# a module of it, `inputs` handed in by specialArgs
{ inputs, ... }:
{
  # systemd-nspawn wants the folders it mounts to be there
  systemd.tmpfiles.rules = [
    "d /srv/cell-universe 0755 root root -"
    "d /var/lib/secrets/cell-universe 0700 root root -"
  ];
  containers.universe = {
    autoStart = true;
    bindMounts."/srv/library" = {
      hostPath = "/srv/cell-universe";
      isReadOnly = false;
    };
    bindMounts."/secrets".hostPath = "/var/lib/secrets/cell-universe";
    config = {
      imports = [ inputs.cell-universe.nixosModules.default ];
      services.cell-universe = {
        enable = true;
        library = "/srv/library";
        adminFile = "/secrets/admin";
        tailscale = true;
      };
      services.tailscale = {
        interfaceName = "userspace-networking";
        port = 0; # any free one, beside the host's own
        authKeyFile = "/secrets/tailscale";
      };
      system.stateVersion = "26.11";
    };
  };
}
```

Two files on the host, before the first start, each a line, readable by root alone:

- `/var/lib/secrets/cell-universe/admin`: the account to sign in with, `user:password`, read on the first start only.
- `/var/lib/secrets/cell-universe/tailscale`: an auth key from [Tailscale's console](https://login.tailscale.com/admin/settings/keys).

Then `nixos-rebuild switch`, and the app is at `https://universe.<tailnet>.ts.net`.
In the console, turn off the machine's key expiry, or it leaves the tailnet when its key runs out.
What each part says: `journalctl -M universe -u cell-universe-space -u cell-universe -u cell-universe-tailscale`.

The module stands on a machine as well as in a container: the same `services.cell-universe`, its `tailscale` then served under the machine's own name, in place of whatever `tailscale serve` had at its root.
Without flakes, import `nix/module.nix` of a checkout.
The library's folder and everything in it are given to the user it runs as, `cell-universe`, at each start.

## The image, anywhere else

`ghcr.io/yggi/cell-universe` runs on x86_64 and arm64, as user 1000, with nothing given to it but two volumes: `/library`, the library's folder, and `/data`, the accounts, the search index and Tailscale's identity.

```yaml
# compose.yaml
services:
  universe:
    image: ghcr.io/yggi/cell-universe:latest
    restart: unless-stopped
    environment:
      CELL_UNIVERSE_SB_ADMIN: 'me:a-long-password' # the first start only; take it out after
      TS_HOSTNAME: universe
      # TS_AUTHKEY: tskey-auth-…   else the log gives an address to sign it in at, once
    volumes:
      - data:/data
      - ./library:/library
volumes:
  data:
```

- **The library's folder is user 1000's**, or the container says it can't write it and stops: `chown -R 1000:1000 library`, or run it as the folder's owner (`user: "1001:1001"`) with a folder of theirs for `/data` too.
- **With `TS_HOSTNAME` or `TS_AUTHKEY`** it joins the tailnet by itself and serves `https://universe.<tailnet>.ts.net`; `docker logs` shows the address to sign it in at.
- **With neither** it only listens on port 8133: publish it to this machine (`-p 127.0.0.1:8133:8133`) for `http://localhost:8133`, or put a proxy that has HTTPS before it.
- `CELL_UNIVERSE_SB_ADMIN_FILE` names a file holding the account instead, for a secret mounted into the container; `TS_LOGIN_SERVER` names a control server other than Tailscale's.
- **Updating** is a pull and a new container; the open apps find the newer build by themselves.
  A commit's own image is `ghcr.io/yggi/cell-universe:<commit>`.

Built here: `nix build .#image && ./result | docker load`, the image then `cell-universe:latest`.

## Each device

Open the address, sign in to SilverBullet once at `/sb/` (it lasts 30 days), then open the app at `/` and install it from the browser's menu.
The device needs Tailscale running to sync; without it the app opens from its copy, with the recordings it has played before.
An address has storage of its own in each browser, so MIDI is allowed again there, and what a browser keeps for itself (the setup loaded, the agent's code) is set again.
An agent's bridge stays on the computer the agent runs on; it is told the address by `CELL_UNIVERSE_ORIGINS=https://universe.<tailnet>.ts.net` ([decision 057](decisions/057-an-agent-reaches-the-app-through-a-bridge.md)).

## Moving a library in

From the local stack: let the app finish syncing, stop `up.mjs`, and copy the library's folder whole, `.git` with it (its revisions), into the server's before the first start: `rsync -a ~/cell-universe-library/ server:/srv/cell-universe/`.
A library kept in a browser alone is exported there and imported in the server's app ([decision 083](decisions/083-the-space-written-as-listed-its-kept-files-bound-a-library-moved-whole.md)).

## Backups

SilverBullet's revisions live in the library's folder, so they go with its disk: copy the library's folder elsewhere, and `/data` or `/var/lib/cell-universe` of the container for the accounts.

## Checked

- `node tools/server/e2e.mjs`: the image as a person starts it ([e2e.md](e2e.md)).
- `nix build -L .#checks.x86_64-linux.module`: the module on a NixOS machine in a virtual one.
- The image joining a tailnet by a key, and staying the same machine when its container is replaced: by hand on 2026-12-22 against Headscale 0.29.8, which gives no certificates, so HTTPS by `tailscale serve` is still to be seen on a tailnet.
