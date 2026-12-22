# The server as a NixOS module (decision 194, docs/server.md): the app and SilverBullet keeping the library on one
# origin, on 127.0.0.1 alone, and given to the tailnet over HTTPS by `tailscale serve`.
{
  config,
  lib,
  pkgs,
  ...
}:
let
  cfg = config.services.cell-universe;
  pinned = import (import ./nixpkgs.nix) { inherit (pkgs.stdenv.hostPlatform) system; };
  inherit (lib) mkEnableOption mkIf mkOption types;
  hardened = {
    User = cfg.user;
    Group = cfg.group;
    Restart = "on-failure";
    RestartSec = 5;
    NoNewPrivileges = true;
    PrivateTmp = true;
    ProtectHome = true;
    ProtectSystem = "strict";
    UMask = "0027";
  };
in
{
  options.services.cell-universe = {
    enable = mkEnableOption "cell-universe, its library kept in SilverBullet";
    package = mkOption {
      type = types.package;
      default = pinned.callPackage ./app.nix { };
      defaultText = "the app built from this checkout";
      description = "The built app: a folder with its index.html.";
    };
    library = mkOption {
      type = types.path;
      default = "/var/lib/cell-universe/library";
      description = "The library's folder: Markdown pages and their files, SilverBullet's space.";
    };
    adminFile = mkOption {
      type = types.path;
      example = "/run/secrets/cell-universe-admin";
      description = ''
        A file holding the first account as `user:password`, read on the first start only. Not a path in the
        configuration, which would copy it into the Nix store for everyone to read.
      '';
    };
    port = mkOption {
      type = types.port;
      default = 8133;
      description = "Where the app and SilverBullet are served, on 127.0.0.1 alone.";
    };
    silverbulletPort = mkOption {
      type = types.port;
      default = 8134;
      description = "Where SilverBullet itself listens, on 127.0.0.1 alone.";
    };
    user = mkOption {
      type = types.str;
      default = "cell-universe";
      description = "The user both run as and the library belongs to.";
    };
    group = mkOption {
      type = types.str;
      default = "cell-universe";
      description = "That user's group.";
    };
    tailscale = mkEnableOption "serving it to the tailnet over HTTPS under this machine's name (`tailscale serve`)";
  };

  config = mkIf cfg.enable {
    users.users = mkIf (cfg.user == "cell-universe") {
      cell-universe = {
        isSystemUser = true;
        inherit (cfg) group;
      };
    };
    users.groups = mkIf (cfg.group == "cell-universe") { cell-universe = { }; };
    # the folder and what is in it given to that user, so a library copied here as root is read and written
    systemd.tmpfiles.rules = [
      "d ${cfg.library} 0750 ${cfg.user} ${cfg.group} -"
      "Z ${cfg.library} - ${cfg.user} ${cfg.group} -"
    ];

    systemd.services.cell-universe-space = {
      description = "SilverBullet keeping cell-universe's library";
      wantedBy = [ "multi-user.target" ];
      after = [ "network.target" ];
      environment = {
        CELL_UNIVERSE_DATA = "/var/lib/cell-universe/silverbullet";
        CELL_UNIVERSE_LIBRARY = cfg.library;
        CELL_UNIVERSE_SB_ADMIN_FILE = "%d/admin";
        CELL_UNIVERSE_SB_PORT = toString cfg.silverbulletPort;
        HOME = "/var/lib/cell-universe";
      };
      serviceConfig = hardened // {
        ExecStart = lib.getExe (pinned.callPackage ./space.nix { silverbullet = pinned.callPackage ./silverbullet.nix { }; });
        # read by systemd as root, so the file needs no owner of its own
        LoadCredential = "admin:${cfg.adminFile}";
        RestartPreventExitStatus = 78;
        StateDirectory = "cell-universe";
        StateDirectoryMode = "0750";
        ReadWritePaths = [ cfg.library ];
      };
    };

    systemd.services.cell-universe = {
      description = "cell-universe, the app and its library on one origin";
      wantedBy = [ "multi-user.target" ];
      after = [
        "network.target"
        "cell-universe-space.service"
      ];
      environment = {
        CELL_UNIVERSE_ADDRESS = "http://:${toString cfg.port}";
        CELL_UNIVERSE_BIND = "bind 127.0.0.1";
        CELL_UNIVERSE_APP = "${cfg.package}";
        CELL_UNIVERSE_SPACE = "127.0.0.1:${toString cfg.silverbulletPort}";
        CELL_UNIVERSE_PROXY = "";
        HOME = "/var/cache/cell-universe";
      };
      serviceConfig = hardened // {
        ExecStart = "${lib.getExe pinned.caddy} run --config ${../tools/local/Caddyfile} --adapter caddyfile";
        CacheDirectory = "cell-universe";
      };
    };

    services.tailscale.enable = mkIf cfg.tailscale (lib.mkDefault true);
    systemd.services.cell-universe-tailscale = mkIf cfg.tailscale {
      description = "cell-universe served to the tailnet over HTTPS";
      wantedBy = [ "multi-user.target" ];
      after = [
        "tailscaled.service"
        "tailscaled-autoconnect.service"
      ];
      wants = [ "tailscaled.service" ];
      # tried until the machine is signed in to the tailnet and the tailnet gives certificates; the journal says which is missing
      startLimitIntervalSec = 0;
      serviceConfig = {
        Type = "oneshot";
        RemainAfterExit = true;
        ExecStart = "${lib.getExe config.services.tailscale.package} serve --bg --yes ${toString cfg.port}";
        TimeoutStartSec = 30;
        Restart = "on-failure";
        RestartSec = 30;
      };
    };
  };
}
