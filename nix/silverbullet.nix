# SilverBullet 3's server from its own release, a static binary per platform, each pinned by its hash: nixpkgs has 2.12.1
# (decision 058).
{ stdenvNoCC, fetchzip }:
let
  sbVersion = "3.0.1";
  sbAssets = {
    x86_64-linux = { asset = "linux-x86_64"; hash = "sha256-xoDcTfbBKP1OevKn2k+w/19Luf/biya2fDz87Dwygiw="; };
    aarch64-linux = { asset = "linux-aarch64"; hash = "sha256-dO+DOfdYocltr2vLnp1V/ovlWaEHKnS0qYq9u+FScnA="; };
    x86_64-darwin = { asset = "darwin-x86_64"; hash = "sha256-9Z+GxBiF7hcnrwno00UB1d6KIJcmHfKqS1CKljl5FjE="; };
    aarch64-darwin = { asset = "darwin-aarch64"; hash = "sha256-RzmhHBfq3xCl2I7wsvP/gYphsj55P4OwWzIrq1iK4IA="; };
  };
  sbAsset = sbAssets.${stdenvNoCC.hostPlatform.system} or (throw "SilverBullet ${sbVersion} has no server for ${stdenvNoCC.hostPlatform.system}");
in
stdenvNoCC.mkDerivation {
  pname = "silverbullet";
  version = sbVersion;
  src = fetchzip {
    url = "https://github.com/silverbulletmd/silverbullet/releases/download/${sbVersion}/silverbullet-server-${sbAsset.asset}.zip";
    hash = sbAsset.hash;
    stripRoot = false;
  };
  dontConfigure = true;
  dontBuild = true;
  installPhase = "install -Dm755 silverbullet $out/bin/silverbullet";
}
