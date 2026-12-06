# The local stack (decision 058): Node for the app and the agent's bridge (decision 057), Caddy to serve the app and
# SilverBullet on one origin, and SilverBullet 3 serving the library's folder as a space the app reads as a repository.
#
#   nix-shell                      then   node tools/local/up.mjs [library folder]
#   nix-shell --run 'node tools/local/up.mjs ~/music/library'
#
# nixpkgs is pinned to one release; SilverBullet 3 isn't in it yet (it has 2.12.1), so its server is taken from its own
# release, a static binary per platform, each pinned by its hash.
{
  pkgs ? import (fetchTarball {
    url = "https://releases.nixos.org/nixpkgs/nixpkgs-27.05pre1133931.0239e8531fa8/nixexprs.tar.xz";
    sha256 = "0wspjsxhik6ygxswgmnbk4kpg0wpxx3cklng2j2n6pqv7nryj35r";
  }) { },
}:
let
  sbVersion = "3.0.1";
  sbAssets = {
    x86_64-linux = { asset = "linux-x86_64"; hash = "sha256-xoDcTfbBKP1OevKn2k+w/19Luf/biya2fDz87Dwygiw="; };
    aarch64-linux = { asset = "linux-aarch64"; hash = "sha256-dO+DOfdYocltr2vLnp1V/ovlWaEHKnS0qYq9u+FScnA="; };
    x86_64-darwin = { asset = "darwin-x86_64"; hash = "sha256-9Z+GxBiF7hcnrwno00UB1d6KIJcmHfKqS1CKljl5FjE="; };
    aarch64-darwin = { asset = "darwin-aarch64"; hash = "sha256-RzmhHBfq3xCl2I7wsvP/gYphsj55P4OwWzIrq1iK4IA="; };
  };
  sbAsset = sbAssets.${pkgs.stdenv.hostPlatform.system} or (throw "SilverBullet ${sbVersion} has no server for ${pkgs.stdenv.hostPlatform.system}");
  silverbullet = pkgs.stdenvNoCC.mkDerivation {
    pname = "silverbullet";
    version = sbVersion;
    src = pkgs.fetchzip {
      url = "https://github.com/silverbulletmd/silverbullet/releases/download/${sbVersion}/silverbullet-server-${sbAsset.asset}.zip";
      hash = sbAsset.hash;
      stripRoot = false;
    };
    dontConfigure = true;
    dontBuild = true;
    installPhase = "install -Dm755 silverbullet $out/bin/silverbullet";
  };
in
pkgs.mkShell {
  packages = [
    pkgs.nodejs_22
    pkgs.caddy
    silverbullet
  ];
  shellHook = ''
    echo "cell-universe: node $(node --version), caddy $(caddy version | cut -d' ' -f1), silverbullet ${sbVersion}"
    echo "  node tools/local/up.mjs [library folder]   the app and SilverBullet keeping the library, http://localhost:8133"
    echo "  node tools/local/up.mjs --backend <url>    the app here, its library in another machine's stack"
    echo "  node tools/mcp/bridge.mjs                  the agent's bridge, started by the agent itself"
  '';
}
