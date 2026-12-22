# The server as an image any container runtime runs (decision 194, docs/server.md): the module's parts, and Tailscale in
# userspace, so it is a machine of the tailnet by itself with no device or capability given to it.
{
  lib,
  dockerTools,
  writeShellApplication,
  coreutils,
  curl,
  caddy,
  tailscale,
  callPackage,
  app,
}:
let
  space = callPackage ./space.nix { silverbullet = callPackage ./silverbullet.nix { }; };
  start = writeShellApplication {
    name = "cell-universe-server";
    runtimeInputs = [
      coreutils
      caddy
      space
      tailscale
    ];
    text = ''
      # the account is SilverBullet's to make on the first start, nobody else's to see
      admin=''${CELL_UNIVERSE_SB_ADMIN:-}
      unset CELL_UNIVERSE_SB_ADMIN
      key=''${TS_AUTHKEY:-}
      unset TS_AUTHKEY
      for d in "$CELL_UNIVERSE_LIBRARY" /data; do
        if ! [ -w "$d" ]; then
          echo "cell-universe: $d can't be written by user $(id -u): give the folder to it, or run the container as the folder's owner (--user)" >&2
          exit 77
        fi
      done
      trap 'trap - TERM INT; kill $(jobs -p) 2>/dev/null; wait; exit 0' TERM INT

      CELL_UNIVERSE_SB_ADMIN=$admin cell-universe-space &
      needed=($!)
      caddy run --config ${../tools/local/Caddyfile} --adapter caddyfile &
      needed+=($!)

      if [ -n "$key" ] || [ -n "''${TS_HOSTNAME:-}" ]; then
        socket=/tmp/tailscaled.sock
        mkdir -p /data/tailscale
        tailscaled --tun=userspace-networking --statedir=/data/tailscale --socket="$socket" &
        needed+=($!)
        (
          until [ -S "$socket" ]; do sleep 0.2; done
          # with no key it says the address to sign in at, and waits
          up=(--hostname="''${TS_HOSTNAME:-universe}" --accept-dns=false)
          if [ -n "''${TS_LOGIN_SERVER:-}" ]; then up+=(--login-server="$TS_LOGIN_SERVER"); fi
          if [ -n "$key" ]; then up+=(--auth-key="$key"); fi
          until tailscale --socket="$socket" up "''${up[@]}"; do sleep 10; done
          until timeout 30 tailscale --socket="$socket" serve --bg --yes 8133; do sleep 30; done
        ) &
      fi
      # any of them gone, the rest go too, so the runtime's restart policy sees it
      wait -n "''${needed[@]}" && code=0 || code=$?
      trap - TERM INT
      # shellcheck disable=SC2046
      kill $(jobs -p) 2>/dev/null || true
      wait
      exit "$code"
    '';
  };
in
dockerTools.streamLayeredImage {
  name = "cell-universe";
  tag = "latest";
  contents = [
    dockerTools.caCertificates
    # its health check, and a shell to look inside with
    dockerTools.binSh
    coreutils
    curl
    tailscale
  ];
  # user 1000's, so a volume made for them is too; any other user may be given with --user and folders of their own
  fakeRootCommands = ''
    mkdir -p data library tmp
    chmod 1777 tmp
    chown 1000:1000 data library
  '';
  config = {
    Entrypoint = [ (lib.getExe start) ];
    User = "1000:1000";
    ExposedPorts."8133/tcp" = { };
    Volumes = {
      "/data" = { };
      "/library" = { };
    };
    Env = [
      "HOME=/tmp"
      "CELL_UNIVERSE_DATA=/data/silverbullet"
      "CELL_UNIVERSE_LIBRARY=/library"
      "CELL_UNIVERSE_ADDRESS=http://:8133"
      "CELL_UNIVERSE_BIND="
      "CELL_UNIVERSE_APP=${app}"
      "CELL_UNIVERSE_SPACE=127.0.0.1:8134"
      "CELL_UNIVERSE_PROXY="
    ];
    Healthcheck = {
      Test = [
        "CMD"
        "/bin/curl"
        "-fsS"
        "http://127.0.0.1:8133/sb/.ping"
      ];
      Interval = 30000000000;
      StartPeriod = 20000000000;
    };
    Labels = {
      "org.opencontainers.image.source" = "https://github.com/yggi/cell-universe";
      "org.opencontainers.image.description" = "cell-universe and SilverBullet keeping its library, on one origin";
      "org.opencontainers.image.licenses" = "MIT";
    };
  };
}
