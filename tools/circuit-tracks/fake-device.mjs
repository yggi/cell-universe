// A fake Circuit Tracks on Web MIDI, for a page's init script (Playwright's addInitScript): "Circuit Tracks MIDI" in and out,
// holding a patch per synth, answering the Current Patch Dump Request and taking Replace Current Patch (Programmer's
// Reference Guide v3, pp. 13–14). What the app sends is kept in `window.__sent`; `window.__circuit.deliver` says something
// from the device. Shared by tools/circuit-tracks/e2e.mjs and tools/seed/e2e.mjs.
export function fakeCircuit() {
  const sent = (window.__sent = []);
  const listeners = new Set();
  const deliver = (bytes) => setTimeout(() => listeners.forEach((l) => l({ data: new Uint8Array(bytes), timeStamp: performance.now() })), 5);
  const held = [null, null];
  const core = () => import('/src/core/index.ts');
  const input = {
    id: 'in',
    name: 'Circuit Tracks MIDI',
    manufacturer: 'Focusrite A.E. Ltd',
    type: 'input',
    state: 'connected',
    connection: 'open',
    addEventListener: (_t, l) => listeners.add(l),
    removeEventListener: (_t, l) => listeners.delete(l),
    open: async () => input,
    close: async () => input,
  };
  const output = {
    id: 'out',
    name: 'Circuit Tracks MIDI',
    manufacturer: 'Focusrite A.E. Ltd',
    type: 'output',
    state: 'connected',
    connection: 'open',
    async send(data) {
      const b = [...data];
      sent.push(b);
      const { initialPatch, renamedPatch, patchSysex } = await core();
      held[0] ??= renamedPatch(initialPatch(), 'Wobble Bass');
      held[1] ??= renamedPatch(initialPatch(), 'Glass Pad');
      const head = b.slice(0, 7).join(',');
      if (head === '240,0,32,41,1,100,64') deliver([...patchSysex(held[b[7]], b[7])]);
      if (head === '240,0,32,41,1,100,0' && b.length === 350) held[b[7]] = new Uint8Array(b.slice(9, 349));
    },
    open: async () => output,
    close: async () => output,
    clear() {},
  };
  window.__circuit = { deliver };
  const access = {
    inputs: new Map([['in', input]]),
    outputs: new Map([['out', output]]),
    sysexEnabled: true,
    onstatechange: null,
    addEventListener() {},
    removeEventListener() {},
  };
  navigator.requestMIDIAccess = async () => access;
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
}
