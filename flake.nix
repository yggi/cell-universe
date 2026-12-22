# The server for a NixOS configuration and as an image (decision 194, docs/server.md). No inputs: nixpkgs is pinned in
# nix/nixpkgs.nix, by its hash, for the local stack's shell too.
{
  description = "cell-universe: the app and SilverBullet keeping its library, as a NixOS module and an image";
  outputs =
    { self }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      each =
        make:
        builtins.listToAttrs (
          map (system: {
            name = system;
            value = make (import (import ./nix/nixpkgs.nix) { inherit system; });
          }) systems
        );
    in
    {
      nixosModules.default =
        { lib, pkgs, ... }:
        {
          imports = [ ./nix/module.nix ];
          services.cell-universe.package = lib.mkDefault self.packages.${pkgs.stdenv.hostPlatform.system}.app;
        };
      packages = each (pkgs: rec {
        app = pkgs.callPackage ./nix/app.nix { sourceRev = self.rev or null; };
        # a script that writes the image: `nix build .#image && ./result | docker load`
        image = pkgs.callPackage ./nix/image.nix { inherit app; };
        default = image;
      });
      checks = each (pkgs: {
        module = pkgs.callPackage ./nix/test.nix { module = self.nixosModules.default; };
      });
    };
}
