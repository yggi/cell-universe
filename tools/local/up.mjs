#!/usr/bin/env node
// The local stack (decisions 058 and 060): the app built and served by Caddy, and SilverBullet 3 serving the library's
// folder as a space under /sb on the same origin, declared to the app as its backend in /backend.json, so the library is
// kept there and synced with the person's own sign-in and no CORS. From `nix-shell` (shell.nix gives node, caddy and
// silverbullet):
//
//   node tools/local/up.mjs [library folder] [--port 8133] [--site <address>] [--build]
//   node tools/local/up.mjs --backend https://home.tailnet.ts.net [--port 8133]
//
//   the library folder   the folder of pages (the app's mirror, decision 015), served as SilverBullet's space; remembered
//   --port               where the app listens on 127.0.0.1 (8133), SilverBullet one above it (8134), never outside
//   --site               Caddy's site address instead, reachable from elsewhere: `https://box.local` (Caddy's own
//                        certificate, trusted once on each device), `music.example.com` (Let's Encrypt). Over Tailscale
//                        keep the default and run `tailscale serve --bg 8133` instead.
//   --build              build the app again (else only when there is no build)
//   --backend            another machine's stack as the backend: /sb passed through to its /sb, no SilverBullet here;
//                        sign in to it through this one (http://localhost:8133/sb/)
//
// The first run provisions SilverBullet: an admin account (CELL_UNIVERSE_SB_ADMIN=user:pass, or asked) and one space,
// `library` at /sb, its folder the library's, its revisions managed (a git history in the folder's `.git`, which the
// mirror never lists). Its data folder is ~/.local/share/cell-universe/silverbullet (CELL_UNIVERSE_DATA).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFIG = process.env.CELL_UNIVERSE_LOCAL ?? join(homedir(), '.config', 'cell-universe', 'local.json');
const DATA = process.env.CELL_UNIVERSE_DATA ?? join(homedir(), '.local', 'share', 'cell-universe', 'silverbullet');
const SPACE = '/sb';

const say = (line) => console.log(`cell-universe: ${line}`);
const fail = (line) => {
  console.error(`cell-universe: ${line}`);
  process.exit(1);
};

// ── what to serve ───────────────────────────────────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const build = args.includes('--build') ? (args.splice(args.indexOf('--build'), 1), true) : false;
const port = Number(flag('--port') ?? 8133);
const site = flag('--site');
const remote = flag('--backend')?.replace(/\/+$/, '').replace(/\/sb$/, '');
if (remote !== undefined && !/^https?:\/\/[^/]+$/.test(remote)) fail(`--backend ${remote} is no stack's address: https://host, its space at /sb`);
if (!Number.isInteger(port) || port < 1 || port > 65534) fail(`--port ${port} is no port`);

let kept = {};
// the library's folder, served as the space; none here when another machine's stack is the backend
try {
  kept = JSON.parse(readFileSync(CONFIG, 'utf8'));
} catch {
  // the first run
}
const library = resolve(args[0] ?? kept.library ?? join(homedir(), 'cell-universe-library'));
if (!remote) {
  mkdirSync(library, { recursive: true });
  mkdirSync(dirname(CONFIG), { recursive: true });
  writeFileSync(CONFIG, JSON.stringify({ ...kept, library }, null, 2) + '\n');
}

const need = (cmd) => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0 || spawnSync(cmd, ['version'], { stdio: 'ignore' }).status === 0;
for (const cmd of remote ? ['caddy'] : ['caddy', 'silverbullet']) if (!need(cmd)) fail(`${cmd} isn't on the PATH: run this from \`nix-shell\` (shell.nix gives it)`);

// ── the app ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const dist = join(ROOT, 'dist');
if (build || !existsSync(join(dist, 'index.html'))) {
  const run = (what, cmd, cmdArgs) => {
    say(what);
    const r = spawnSync(cmd, cmdArgs, { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) fail(`${cmd} ${cmdArgs.join(' ')} failed`);
  };
  if (!existsSync(join(ROOT, 'node_modules'))) run('installing the app’s dependencies (npm ci)…', 'npm', ['ci']);
  run('building the app…', 'npm', ['run', 'build']);
}

// ── SilverBullet ────────────────────────────────────────────────────────────────────────────────────────────────────

async function ask(question, hidden = false) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) rl._writeToOutput = (s) => rl.output.write(s.startsWith(question) ? s : '');
  const answer = await new Promise((r) => rl.question(question, r));
  rl.close();
  if (hidden) process.stdout.write('\n');
  return answer.trim();
}

if (remote) {
  // another machine's SilverBullet keeps the library
} else if (!existsSync(join(DATA, 'server.json'))) {
  let admin = process.env.CELL_UNIVERSE_SB_ADMIN;
  if (!admin) {
    if (!process.stdin.isTTY) fail('SilverBullet needs an admin account the first time: set CELL_UNIVERSE_SB_ADMIN=user:pass');
    say('SilverBullet needs an account the first time; you sign in with it in the browser.');
    const user = await ask('  user: ');
    const pass = await ask('  password: ', true);
    admin = `${user}:${pass}`;
  }
  if (!/^[^:]+:.{6,}$/.test(admin)) fail('the admin account is user:pass, the password at least 6 characters');
  mkdirSync(DATA, { recursive: true });
  const r = spawnSync('silverbullet', ['setup', '--admin', admin, '--space', 'library', '--at', SPACE, '--space-folder', library, DATA], { encoding: 'utf8' });
  if (r.status !== 0) fail(`silverbullet setup failed:\n${r.stdout}${r.stderr}`);
  say(`SilverBullet provisioned in ${DATA}: the space \`library\` at ${SPACE}, its folder ${library}`);
} else {
  try {
    const spaces = JSON.parse(readFileSync(join(DATA, 'spaces.json'), 'utf8'));
    const at = Object.values(spaces).find((s) => s?.binding?.prefix === SPACE);
    if (!at) say(`SilverBullet has no space at ${SPACE}; add one in its Dashboard, its folder ${library}`);
    else if (resolve(at.folder) !== library)
      say(`SilverBullet's space at ${SPACE} serves ${at.folder}, not ${library}: change its folder in its Dashboard, or in ${join(DATA, 'spaces.json')} while it is stopped`);
  } catch {
    // its own business: it says what is wrong when it starts
  }
}

// ── Caddy, on one origin ────────────────────────────────────────────────────────────────────────────────────────────

const sbPort = port + 1;
const address = site ?? `http://:${port}`;
const caddyfile = `# Written by tools/local/up.mjs (decision 058): the app, and SilverBullet's space under ${SPACE}, on one origin.
{
	admin off
}
${address} {
${site ? '' : '\tbind 127.0.0.1\n'}	redir ${SPACE} ${SPACE}/ 308
	handle /backend.json {
		header Content-Type application/json
		header Cache-Control no-cache
		respond \`{"silverbullet": "${SPACE}"}\` 200
	}
	# the space, the server's other spaces (repositories of their own) and SilverBullet's own pages (its Dashboard)
	@silverbullet path ${SPACE}/* /spaces/* /.*
	handle @silverbullet {
${
  remote
    ? `		reverse_proxy ${remote} {
			header_up Host {upstream_hostport}
		}`
    : `		reverse_proxy 127.0.0.1:${sbPort}`
}
	}
	handle {
		root * ${JSON.stringify(dist)}
		header /sw.js Cache-Control no-cache
		try_files {path} /index.html
		file_server
	}
}
`;
const caddyPath = join(DATA, '..', 'Caddyfile');
mkdirSync(dirname(caddyPath), { recursive: true });
writeFileSync(caddyPath, caddyfile);

const children = [];
const start = (name, cmd, cmdArgs) => {
  const child = spawn(cmd, cmdArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
  const prefix = (chunk) =>
    String(chunk)
      .split('\n')
      .filter(Boolean)
      .forEach((l) => process.stdout.write(`${name}: ${l}\n`));
  if (process.env.CELL_UNIVERSE_QUIET) (child.stdout.resume(), child.stderr.resume());
  else (child.stdout.on('data', prefix), child.stderr.on('data', prefix));
  child.on('exit', (code) => {
    if (stopping) return;
    say(`${name} stopped (${code}); stopping the rest`);
    stop(1);
  });
  children.push(child);
};
let stopping = false;
const stop = (code = 0) => {
  stopping = true;
  for (const c of children) c.kill('SIGTERM');
  setTimeout(() => process.exit(code), 300);
};
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

if (!remote) start('silverbullet', 'silverbullet', ['-L', '127.0.0.1', '-p', String(sbPort), DATA]);
start('caddy', 'caddy', ['run', '--config', caddyPath, '--adapter', 'caddyfile']);

// ready when both answer through Caddy
const base = site ? (site.includes('://') ? site : `https://${site}`) : `http://localhost:${port}`;
for (let i = 0; i < 100; i++) {
  await new Promise((r) => setTimeout(r, 200));
  try {
    const [app, sb] = await Promise.all([fetch(`${base}/`), fetch(`${base}${SPACE}/.ping`)]);
    if (app.ok && sb.ok) {
      say(`the app is at ${base}/ and SilverBullet at ${base}${SPACE}/`);
      say(`SilverBullet's Dashboard is at ${base}/.dashboard; a space made there at /spaces/<name> can be added as a repository`);
      say(`sign in to SilverBullet there once${remote ? ` (it is ${remote}'s)` : ''}; the app keeps its library in it, synced as you go`);
      say('the agent’s bridge is started by the agent: node tools/mcp/bridge.mjs (decision 057)');
      console.log('READY');
      break;
    }
  } catch {
    // not yet
  }
  if (i === 99) say(`${base} doesn't answer yet; the logs above say why`);
}
