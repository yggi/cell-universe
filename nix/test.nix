# The module on a NixOS machine, as docs/server.md sets one up but for the tailnet: the space provisioned from the
# account's file, a stranger refused, the app and the library served to this machine alone, and both back after a restart.
#   nix build -L .#checks.x86_64-linux.module
{ testers, module }:
testers.runNixOSTest {
  name = "cell-universe-server";
  nodes.universe =
    { pkgs, ... }:
    {
      imports = [ module ];
      environment.etc."admin".text = "me:secret123";
      environment.systemPackages = [ pkgs.curl ];
      services.cell-universe = {
        enable = true;
        library = "/srv/library";
        adminFile = "/etc/admin";
      };
    };
  testScript = ''
    base = "http://127.0.0.1:8133"
    code = "curl -s -o /dev/null -w '%{http_code}' -H 'X-Sync-Mode: true'"

    def up():
        universe.wait_for_unit("cell-universe-space.service")
        universe.wait_for_unit("cell-universe.service")
        universe.wait_until_succeeds(f"curl -fsS {base}/sb/.ping", timeout=60)

    up()
    with subtest("the app is served, and the space declared"):
        assert "<title>cell-universe" in universe.succeed(f"curl -fsS {base}/")
        assert universe.succeed(f"curl -fsS {base}/backend.json").strip() == '{"silverbullet": "/sb"}'
    with subtest("a stranger is refused, the account let in"):
        assert universe.succeed(f"{code} {base}/sb/.fs") == "401"
        universe.succeed(f"curl -fsS -c /tmp/me -d 'username=me&password=secret123' {base}/sb/.auth")
        universe.succeed(f"curl -fsS -b /tmp/me -H 'X-Sync-Mode: true' -X PUT --data '# Plan' {base}/sb/.fs/notes/plan.md")
        assert universe.succeed("cat /srv/library/notes/plan.md") == "# Plan"
        assert universe.succeed("stat -c %U /srv/library/notes/plan.md").strip() == "cell-universe"
    with subtest("a library copied in as root is given to the service's user"):
        universe.succeed("mkdir /srv/library/old && echo old > /srv/library/old/page.md && systemd-tmpfiles --create")
        assert universe.succeed("stat -c %U /srv/library/old/page.md").strip() == "cell-universe"
    with subtest("nothing listens beyond this machine"):
        universe.fail("ss -ltnH | grep -E ':(8133|8134) ' | grep -v 127.0.0.1")
    with subtest("restarted, the account and the library are there"):
        universe.succeed("systemctl restart cell-universe-space cell-universe")
        up()
        assert universe.succeed(f"curl -fsS -b /tmp/me -H 'X-Sync-Mode: true' {base}/sb/.fs/notes/plan.md") == "# Plan"
  '';
}
