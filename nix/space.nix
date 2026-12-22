# SilverBullet serving the library's folder at /sb (decision 194), for the NixOS module and the image: the first run
# provisions it as `tools/local/up.mjs` does, with an account and one space, `library`.
#
#   CELL_UNIVERSE_DATA            SilverBullet's own folder: accounts, spaces, its search index
#   CELL_UNIVERSE_LIBRARY         the library's folder
#   CELL_UNIVERSE_SB_ADMIN_FILE   a file holding the first account as user:password, or
#   CELL_UNIVERSE_SB_ADMIN        the account itself; asked for the first time only
{
  writeShellApplication,
  coreutils,
  gitMinimal,
  silverbullet,
}:
writeShellApplication {
  name = "cell-universe-space";
  # git keeps the space's revisions
  runtimeInputs = [
    coreutils
    gitMinimal
    silverbullet
  ];
  text = ''
    data=$CELL_UNIVERSE_DATA library=$CELL_UNIVERSE_LIBRARY
    if [ ! -e "$data/server.json" ]; then
      admin=''${CELL_UNIVERSE_SB_ADMIN:-}
      if [ -n "''${CELL_UNIVERSE_SB_ADMIN_FILE:-}" ]; then admin=$(head -n 1 "$CELL_UNIVERSE_SB_ADMIN_FILE"); fi
      name=''${admin%%:*} password=''${admin#*:}
      if [ -z "$name" ] || [ "$name" = "$admin" ] || [ "''${#password}" -lt 6 ]; then
        echo "cell-universe: the first start needs an account to make: user:password, the password at least 6 characters, in CELL_UNIVERSE_SB_ADMIN or a file named by CELL_UNIVERSE_SB_ADMIN_FILE" >&2
        exit 78
      fi
      mkdir -p "$data" "$library"
      silverbullet setup --admin "$admin" --space library --at /sb --space-folder "$library" "$data"
      echo "cell-universe: SilverBullet provisioned, its space the library in $library"
    fi
    unset CELL_UNIVERSE_SB_ADMIN
    exec silverbullet -L 127.0.0.1 -p "''${CELL_UNIVERSE_SB_PORT:-8134}" "$data"
  '';
}
