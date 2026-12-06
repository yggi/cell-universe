#!/usr/bin/env node
// The agent bridge (decision 057): an MCP server over stdio for the person's agent (Claude Desktop, Claude Code, any
// MCP client), and a link on 127.0.0.1 that the app's tab opens. It knows MCP and the link, nothing of the library: the
// tab declares its tools and answers their calls. Node alone, no dependency (decision 014).
//
//   Claude Code:     claude mcp add cell-universe -- node /path/to/cell-universe/tools/mcp/bridge.mjs
//   Claude Desktop:  "mcpServers": { "cell-universe": { "command": "node", "args": ["/path/to/…/tools/mcp/bridge.mjs"] } }
//
// The link: the tab opens `GET /link?code=…` as Server-Sent Events and is sent `hello`, then each `call`; it posts its
// tools to `/tools` and each answer to `/answer`, the code in `x-cell-universe-code`. Only the app's origins are
// answered, and only with the code made on the first run, kept in ~/.config/cell-universe/bridge.json.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';

const VERSION = '0.1.0';
const PORT = Number(process.env.CELL_UNIVERSE_PORT ?? 47133);
/** How long a call waits for the tab's answer, or since the tab last said it is still working on it. */
const WAIT_MS = Number(process.env.CELL_UNIVERSE_WAIT_MS ?? 30_000);
const CONFIG = process.env.CELL_UNIVERSE_CONFIG ?? join(homedir(), '.config', 'cell-universe', 'bridge.json');
const ORIGINS = new Set(['https://yggi.github.io', ...(process.env.CELL_UNIVERSE_ORIGINS ?? '').split(',').filter(Boolean)]);
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
/** MCP's versions this speaks, newest first: only tools, which each of them has. */
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const BODY_LIMIT = 8 << 20;
const HEARTBEAT_MS = 15_000;

const log = (...words) => process.stderr.write(`cell-universe bridge: ${words.join(' ')}\n`);

/** The code a tab must show: made once, kept beside the person's other settings. */
function theCode() {
  try {
    const kept = JSON.parse(readFileSync(CONFIG, 'utf8'));
    if (typeof kept.code === 'string' && kept.code.length >= 8) return kept.code;
  } catch {
    // none yet, or unreadable: a new one
  }
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(8);
  const raw = [...bytes].map((b) => letters[b % letters.length]).join('');
  const code = `${raw.slice(0, 4)}-${raw.slice(4)}`;
  mkdirSync(dirname(CONFIG), { recursive: true });
  writeFileSync(CONFIG, JSON.stringify({ code }, null, 2) + '\n', { mode: 0o600 });
  return code;
}

const CODE = theCode();
const sameCode = (given) => {
  const a = Buffer.from(String(given ?? ''));
  const b = Buffer.from(CODE);
  return a.length === b.length && timingSafeEqual(a, b);
};

// ── the tab ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The linked tab: its event stream, its tools, since when. */
let tab = null;
/** Calls sent to the tab, waiting for its answer, by id. */
const waiting = new Map();
let nextCall = 1;
/** Why the link can't be served, when it can't (the port taken). */
let down = '';

function event(res, name, data) {
  res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
}

function failWaiting(why) {
  for (const [id, w] of waiting) {
    clearTimeout(w.timer);
    w.done({ text: why, error: true });
    waiting.delete(id);
  }
}

function unlink(res, why) {
  if (!tab || tab.res !== res) return;
  clearInterval(tab.beat);
  tab = null;
  failWaiting(why);
  toolsChanged();
}

function headersFor(origin) {
  return origin ? { 'access-control-allow-origin': origin, vary: 'origin' } : {};
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const parts = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > BODY_LIMIT) {
        reject(new Error('too large'));
        req.destroy();
      } else parts.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || 'null'));
      } catch {
        reject(new Error('not JSON'));
      }
    });
    req.on('error', reject);
  });
}

/** A tool as the tab declares it, checked before it is listed. */
function aTool(t) {
  return (
    t &&
    typeof t.name === 'string' &&
    /^[A-Za-z0-9_.-]{1,64}$/.test(t.name) &&
    typeof t.description === 'string' &&
    t.inputSchema &&
    typeof t.inputSchema === 'object' &&
    t.inputSchema.type === 'object'
  );
}

const server = createServer(async (req, res) => {
  const origin = req.headers.origin;
  // a request addressed by another name is refused, so a site whose name is made to point here (DNS rebinding) is not served
  const host = (req.headers.host ?? '').replace(/:\d+$/, '');
  if (host !== '127.0.0.1' && host !== 'localhost') {
    res.writeHead(421).end();
    return;
  }
  // a page of another site is refused: the browser says where it is from (decision 057)
  if (origin && !ORIGINS.has(origin) && !LOCAL.test(origin)) {
    res.writeHead(403).end();
    return;
  }
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const cors = headersFor(origin);

  if (req.method === 'OPTIONS') {
    res
      .writeHead(204, {
        ...cors,
        'access-control-allow-methods': 'GET, POST',
        'access-control-allow-headers': 'content-type, x-cell-universe-code',
        'access-control-allow-private-network': 'true',
        'access-control-max-age': '600',
      })
      .end();
    return;
  }

  if (req.method === 'GET' && url.pathname === '/link') {
    if (!sameCode(url.searchParams.get('code'))) {
      res.writeHead(403, cors).end();
      return;
    }
    res.writeHead(200, { ...cors, 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    // the newest tab is linked, the one before told why it isn't
    if (tab) {
      const was = tab.res;
      event(was, 'replaced', { why: 'Another tab linked to the bridge.' });
      unlink(was, 'Another tab linked to the bridge while this call ran.');
      was.end();
    }
    const beat = setInterval(() => res.write(': beat\n\n'), HEARTBEAT_MS);
    tab = { res, tools: [], since: new Date(), beat };
    event(res, 'hello', { bridge: VERSION });
    req.on('close', () => unlink(res, 'The app’s tab went away while this call ran.'));
    log('a tab linked');
    return;
  }

  if (req.method === 'POST' && (url.pathname === '/tools' || url.pathname === '/answer')) {
    if (!sameCode(req.headers['x-cell-universe-code'])) {
      res.writeHead(403, cors).end();
      return;
    }
    let body;
    try {
      body = await readBody(req);
    } catch (e) {
      res.writeHead(400, cors).end(String(e.message));
      return;
    }
    if (url.pathname === '/tools') {
      if (!tab || !body || !Array.isArray(body.tools)) {
        res.writeHead(409, cors).end();
        return;
      }
      tab.tools = body.tools.filter(aTool);
      toolsChanged();
      log(`the tab offers ${tab.tools.length} tools`);
    } else {
      const w = body && waiting.get(body.id);
      if (w && body.working) w.working(typeof body.text === 'string' ? body.text.slice(0, 200) : '');
      else if (w) {
        clearTimeout(w.timer);
        waiting.delete(body.id);
        w.done({ text: String(body.text ?? ''), error: !!body.error });
      }
    }
    res.writeHead(204, cors).end();
    return;
  }

  res.writeHead(404, cors).end();
});

server.on('error', (e) => {
  down = e.code === 'EADDRINUSE' ? `Port ${PORT} is taken: another bridge is running (perhaps another agent's), and no tab can link to this one.` : String(e.message);
  log(down);
});
server.listen(PORT, '127.0.0.1', () => {
  const port = server.address().port;
  log(`listening on 127.0.0.1:${port}; the code is ${CODE}`);
});

/**
 * Sends a call to the tab and waits for its answer, or says why there is none. A call the tab says it is still working
 * on (a sequence played on the app's clock, a question the person is answering) waits again from then, and the client
 * is told its progress when it asked to be.
 */
function callTab(name, args, progressToken) {
  if (!tab) return Promise.resolve({ text: notLinked(), error: true });
  const id = String(nextCall++);
  return new Promise((done) => {
    const late = () =>
      setTimeout(() => {
        waiting.delete(id);
        done({ text: `The app didn’t answer ${name} within ${WAIT_MS / 1000} s.`, error: true });
      }, WAIT_MS);
    let steps = 0;
    const w = {
      done,
      timer: late(),
      working(message) {
        clearTimeout(w.timer);
        w.timer = late();
        if (progressToken !== undefined) send({ jsonrpc: '2.0', method: 'notifications/progress', params: { progressToken, progress: ++steps, ...(message ? { message } : {}) } });
      },
    };
    waiting.set(id, w);
    event(tab.res, 'call', { id, name, arguments: args ?? {} });
  });
}

// ── MCP over stdio ──────────────────────────────────────────────────────────────────────────────────────────────────

const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
let initialised = false;

function toolsChanged() {
  if (initialised) send({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' });
}

const STATUS = {
  name: 'cell_universe_status',
  title: 'Is cell-universe linked?',
  description:
    'Says whether a cell-universe tab is linked to this bridge and what its tools are; when none is, how the person links one. Call it first when the other cell-universe tools are missing.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
};

function notLinked() {
  if (down) return down;
  const port = server.address()?.port ?? PORT;
  return [
    'No cell-universe tab is linked to the bridge.',
    'Ask the person to open cell-universe in Chrome (https://yggi.github.io/cell-universe/, or their own `npm run dev`),',
    `then Settings → Agent: port ${port}, code ${CODE}, and turn the link on. Chrome may ask whether the page may reach apps on this device: allow it.`,
  ].join('\n');
}

function status() {
  if (!tab) return notLinked();
  const names = tab.tools.map((t) => t.name).join(', ') || 'none yet';
  return `A cell-universe tab is linked, since ${tab.since.toISOString()}. Its tools: ${names}.`;
}

const asMcp = (t) => ({
  name: t.name,
  ...(t.title ? { title: t.title } : {}),
  description: t.description,
  inputSchema: t.inputSchema,
  annotations: { readOnlyHint: !!t.readOnly, ...(t.title ? { title: t.title } : {}) },
});

async function handle(msg) {
  const { id, method, params } = msg ?? {};
  const answer = (result) => id !== undefined && send({ jsonrpc: '2.0', id, result });
  const fail = (code, message) => id !== undefined && send({ jsonrpc: '2.0', id, error: { code, message } });
  switch (method) {
    case 'initialize': {
      const asked = params?.protocolVersion;
      answer({
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: { listChanged: true } },
        serverInfo: { name: 'cell-universe', title: 'cell-universe', version: VERSION },
        instructions:
          'cell-universe is the person’s library of samples, patches, scores and devices, kept in a browser tab. Its tools run in that tab; when they are missing, call cell_universe_status.',
      });
      return;
    }
    case 'notifications/initialized':
      initialised = true;
      return;
    case 'ping':
      answer({});
      return;
    case 'tools/list':
      answer({ tools: [STATUS, ...(tab?.tools ?? []).map(asMcp)] });
      return;
    case 'tools/call': {
      const name = params?.name;
      if (name === STATUS.name) {
        answer({ content: [{ type: 'text', text: status() }] });
        return;
      }
      if (tab && !tab.tools.some((t) => t.name === name)) {
        fail(-32602, `No tool ${name}`);
        return;
      }
      const r = await callTab(name, params?.arguments, params?._meta?.progressToken);
      answer({ content: [{ type: 'text', text: r.text }], ...(r.error ? { isError: true } : {}) });
      return;
    }
    default:
      if (id !== undefined && method) fail(-32601, `No method ${method}`);
  }
}

const lines = createInterface({ input: process.stdin });
lines.on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  if (Array.isArray(msg)) {
    send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'No batches' } });
    return;
  }
  handle(msg).catch((e) => log('a message failed:', e?.message ?? e));
});
// the client closed stdin: it is done with this bridge
lines.on('close', () => process.exit(0));
