# nixpkgs pinned to one release, for the local stack's shell (shell.nix), the server's NixOS module and its image
# (decisions 058 and 194): one pin, moved here.
fetchTarball {
  url = "https://releases.nixos.org/nixpkgs/nixpkgs-27.05pre1133931.0239e8531fa8/nixexprs.tar.xz";
  sha256 = "0wspjsxhik6ygxswgmnbk4kpg0wpxx3cklng2j2n6pqv7nryj35r";
}
