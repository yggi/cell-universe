# The app built as GitHub Pages builds it (`npm run build`), for a server to serve (decision 194). Its dependencies come
# from package-lock.json, each by its own hash there, so nothing here changes when they do; the family's packages are
# commits on GitHub, fetched over HTTPS.
{
  lib,
  buildNpmPackage,
  importNpmLock,
  nodejs_22,
  # the commit the app is built from, where it is known: the system tab says it (decision 076)
  sourceRev ? null,
}:
let
  root = ../.;
  packageLock = builtins.fromJSON (
    builtins.replaceStrings [ "git+ssh://git@github.com/" ] [ "git+https://github.com/" ] (builtins.readFile ../package-lock.json)
  );
in
buildNpmPackage {
  pname = "cell-universe";
  version = (lib.importJSON ../package.json).version;
  src = lib.fileset.toSource {
    inherit root;
    fileset = lib.fileset.unions [
      ../index.html
      ../package.json
      ../package-lock.json
      ../public
      ../src
      ../svelte.config.js
      ../tsconfig.json
      ../vite.config.ts
    ];
  };
  nodejs = nodejs_22;
  npmDeps = importNpmLock {
    npmRoot = root;
    inherit packageLock;
  };
  npmConfigHook = importNpmLock.npmConfigHook;
  env = lib.optionalAttrs (sourceRev != null) {
    GITHUB_SHA = sourceRev;
    GITHUB_REF_NAME = "nix";
  };
  # npm links a package given as a folder; a copy in its place finds its peers beside it, as npm ci lays them out
  preBuild = ''
    for p in node_modules/@yggi/*; do
      if [ -L "$p" ]; then
        from=$(readlink -f "$p")
        rm "$p"
        cp -r --no-preserve=mode "$from" "$p"
      fi
    done
  '';
  installPhase = "cp -r dist $out";
}
