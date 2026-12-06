// The bridge run as an agent's client runs it (decision 057): MCP over its stdin and stdout, and a tab linked over
// 127.0.0.1 as the app links, with the origin a browser would send.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { request, type IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BRIDGE_PORT } from '../../src/core';

const APP = 'https://yggi.github.io';
type Msg = { id?: number; method?: string; result?: any; error?: { code: number; message: string } };

let bridge: ChildProcessWithoutNullStreams;
let port = 0;
let code = '';
let config = '';
const got: Msg[] = [];
let nextId = 1;

function waitFor<T>(find: () => T | undefined, what: string, ms = 3000): Promise<T> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const v = find();
      if (v !== undefined) resolve(v);
      else if (Date.now() - start > ms) reject(new Error(`no ${what}`));
      else setTimeout(tick, 10);
    };
    tick();
  });
}

async function rpc(method: string, params?: unknown): Promise<Msg> {
  const id = nextId++;
  bridge.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }) + '\n');
  return waitFor(() => got.find((m) => m.id === id), `answer to ${method}`);
}

const listChanges = () => got.filter((m) => m.method === 'notifications/tools/list_changed').length;
const progress = () => got.filter((m) => m.method === 'notifications/progress').map((m) => (m as { params: Record<string, unknown> }).params);

/** A tab's link: its status, and the events it is sent, by name. */
function link(withCode: string, origin = APP): Promise<{ status: number; events: { name: string; data: any }[]; close: () => void }> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port, path: `/link?code=${encodeURIComponent(withCode)}`, headers: { origin, accept: 'text/event-stream' } },
      (res: IncomingMessage) => {
        const events: { name: string; data: any }[] = [];
        let buffer = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          buffer += chunk;
          let at: number;
          while ((at = buffer.indexOf('\n\n')) >= 0) {
            const block = buffer.slice(0, at);
            buffer = buffer.slice(at + 2);
            const name = /^event: (.*)$/m.exec(block)?.[1];
            const data = /^data: (.*)$/m.exec(block)?.[1];
            if (name && data) events.push({ name, data: JSON.parse(data) });
          }
        });
        resolve({ status: res.statusCode ?? 0, events, close: () => req.destroy() });
      },
    );
    req.on('error', (e) => (/socket hang up|ECONNRESET/.test(e.message) ? undefined : reject(e)));
    req.end();
  });
}

function send(method: 'POST' | 'OPTIONS', path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; headers: IncomingMessage['headers'] }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers: { origin: APP, 'content-type': 'application/json', ...headers } }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}
const post = (path: string, body: unknown, withCode = code) => send('POST', path, body, { 'x-cell-universe-code': withCode });

const ECHO = { name: 'echo', description: 'Says what it is given.', inputSchema: { type: 'object', properties: { say: { type: 'string' } } }, readOnly: true };

beforeAll(async () => {
  config = join(mkdtempSync(join(tmpdir(), 'bridge-')), 'bridge.json');
  bridge = spawn(process.execPath, ['tools/mcp/bridge.mjs'], { env: { ...process.env, CELL_UNIVERSE_PORT: '0', CELL_UNIVERSE_CONFIG: config, CELL_UNIVERSE_WAIT_MS: '400' } });
  let out = '';
  bridge.stdout.setEncoding('utf8').on('data', (c: string) => {
    out += c;
    let at: number;
    while ((at = out.indexOf('\n')) >= 0) {
      got.push(JSON.parse(out.slice(0, at)));
      out = out.slice(at + 1);
    }
  });
  let err = '';
  bridge.stderr.setEncoding('utf8').on('data', (c: string) => (err += c));
  const m = await waitFor(() => /listening on 127\.0\.0\.1:(\d+); the code is (\S+)/.exec(err) ?? undefined, 'listening');
  port = Number(m[1]);
  code = m[2]!;
});

afterAll(() => bridge?.kill());

describe('the bridge', () => {
  it('keeps the code it makes, and listens on the app’s port by default', () => {
    expect(JSON.parse(readFileSync(config, 'utf8'))).toEqual({ code });
    expect(code).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect(readFileSync('tools/mcp/bridge.mjs', 'utf8')).toContain(`CELL_UNIVERSE_PORT ?? ${BRIDGE_PORT}`);
  });

  it('answers MCP’s handshake with tools that may change', async () => {
    const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
    expect(init.result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: { listChanged: true } }, serverInfo: { name: 'cell-universe' } });
    bridge.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    expect((await rpc('ping')).result).toEqual({});
    expect((await rpc('resources/list')).error?.code).toBe(-32601);
    const unknown = await rpc('initialize', { protocolVersion: '1999-01-01' });
    expect(unknown.result.protocolVersion).toBe('2025-11-25');
  });

  it('lists only its own status while no tab is linked, which says how to link one', async () => {
    const list = await rpc('tools/list');
    expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual(['cell_universe_status']);
    const status = await rpc('tools/call', { name: 'cell_universe_status', arguments: {} });
    expect(status.result.content[0].text).toContain(`port ${port}, code ${code}`);
    const call = await rpc('tools/call', { name: 'echo', arguments: {} });
    expect(call.result.isError).toBe(true);
    expect(call.result.content[0].text).toMatch(/No cell-universe tab is linked/);
  });

  it('refuses another site’s page and a wrong code', async () => {
    expect((await link(code, 'https://example.com')).status).toBe(403);
    expect((await link('wrong-code')).status).toBe(403);
    expect((await post('/tools', { tools: [] }, 'wrong-code')).status).toBe(403);
    const pre = await send('OPTIONS', '/tools');
    expect(pre.status).toBe(204);
    expect(pre.headers['access-control-allow-origin']).toBe(APP);
    expect(pre.headers['access-control-allow-private-network']).toBe('true');
    expect((await send('OPTIONS', '/tools', undefined, { origin: 'http://localhost:5173' })).headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect((await send('OPTIONS', '/tools', undefined, { origin: 'https://localhost' })).headers['access-control-allow-origin']).toBe('https://localhost');
    expect((await send('OPTIONS', '/tools', undefined, { origin: 'http://localhost.example.com' })).status).toBe(403);
  });

  it('relays a call to the linked tab and its answer back, and fails one left unanswered', async () => {
    const tab = await link(code);
    expect(tab.status).toBe(200);
    await waitFor(() => tab.events.find((e) => e.name === 'hello'), 'hello');
    const before = listChanges();
    expect((await post('/tools', { tools: [ECHO, { name: 'bad name!', description: '', inputSchema: {} }] })).status).toBe(204);
    await waitFor(() => (listChanges() > before ? true : undefined), 'list_changed');

    const list = await rpc('tools/list');
    expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual(['cell_universe_status', 'echo']);
    expect(list.result.tools[1].annotations.readOnlyHint).toBe(true);
    expect((await rpc('tools/call', { name: 'nothing', arguments: {} })).error?.code).toBe(-32602);

    const asked = rpc('tools/call', { name: 'echo', arguments: { say: 'hi' } });
    const call = await waitFor(() => tab.events.find((e) => e.name === 'call')?.data, 'call');
    expect(call).toMatchObject({ name: 'echo', arguments: { say: 'hi' } });
    await post('/answer', { id: call.id, text: 'hi' });
    expect((await asked).result).toEqual({ content: [{ type: 'text', text: 'hi' }] });

    const failed = rpc('tools/call', { name: 'echo', arguments: { say: 'again' } });
    await post('/answer', { id: 'not-asked', text: 'ignored' });
    expect((await failed).result).toMatchObject({ isError: true, content: [{ text: 'The app didn’t answer echo within 0.4 s.' }] });

    // a call the tab says it is still working on waits on past the bridge's wait, its progress told to the client
    const slow = rpc('tools/call', { name: 'echo', arguments: { say: 'slow' }, _meta: { progressToken: 7 } });
    const slowCall = await waitFor(() => tab.events.find((e) => e.name === 'call' && e.data.arguments?.say === 'slow')?.data as { id: string } | undefined, 'the slow call');
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => setTimeout(r, 250));
      await post('/answer', { id: slowCall.id, working: true, text: `step ${i + 1}` });
    }
    await post('/answer', { id: slowCall.id, text: 'done' });
    expect((await slow).result).toEqual({ content: [{ type: 'text', text: 'done' }] });
    expect(progress().filter((p) => p.progressToken === 7)).toEqual([1, 2, 3].map((n) => ({ progressToken: 7, progress: n, message: `step ${n}` })));
    tab.close();
  });

  it('links the newest tab and tells the one before; a tab gone, its tools go too', async () => {
    const first = await link(code);
    await waitFor(() => first.events.find((e) => e.name === 'hello'), 'first hello');
    await post('/tools', { tools: [ECHO] });
    const second = await link(code);
    await waitFor(() => second.events.find((e) => e.name === 'hello'), 'second hello');
    await waitFor(() => first.events.find((e) => e.name === 'replaced'), 'replaced');
    expect((await rpc('tools/list')).result.tools).toHaveLength(1); // the new tab hasn't sent its tools yet
    const before = listChanges();
    second.close();
    await waitFor(() => (listChanges() > before ? true : undefined), 'list_changed as the tab goes');
    expect((await rpc('tools/call', { name: 'echo', arguments: {} })).result.isError).toBe(true);
  });
});
