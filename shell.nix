# The local stack (decision 058): Node for the app and the agent's bridge (decision 057), Caddy to serve the app and
# SilverBullet on one origin, and SilverBullet 3 serving the library's folder as a space the app reads as a repository.
#
#   nix-shell                      then   node tools/local/up.mjs [library folder]
#   nix-shell --run 'node tools/local/up.mjs ~/music/library'
#
# nixpkgs and SilverBullet are pinned in nix/, for the server too (decision 194).
{
  pkgs ? import (import ./nix/nixpkgs.nix) { },
}:
let
  silverbullet = pkgs.callPackage ./nix/silverbullet.nix { };
in
pkgs.mkShell {
  packages = [
    pkgs.nodejs_22
    pkgs.caddy
    silverbullet
  ];
  shellHook = ''
    echo "cell-universe: node $(node --version), caddy $(caddy version | cut -d' ' -f1), silverbullet ${silverbullet.version}"
    echo "  node tools/local/up.mjs [library folder]   the app and SilverBullet keeping the library, http://localhost:8133"
    echo "  node tools/local/up.mjs --backend <url>    the app here, its library in another machine's stack"
    echo "  node tools/mcp/bridge.mjs                  the agent's bridge, started by the agent itself"
  '';
}
