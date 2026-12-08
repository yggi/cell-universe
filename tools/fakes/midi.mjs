// One harness for the drivers' models (decision 112): any model on Web MIDI, for a page's init script (Playwright's
// `page.addInitScript(fakeMidi, [{ driver: 'circuit-tracks', options: { … } }])`). Each model's ports are listed as an
// input and an output of their names; what the app sends one goes to its model, and what the model sends back arrives
// on the input of that port after the device's `latency` in ms (5 by default; 0 at once, as ep133-sysex's fake answers). In the page:
// - `window.__sent`: every message the app sent, its bytes; `window.__fakes.log`: each with the port's name and the time it
//   was to go out, `{ to, bytes, at }`.
// - `window.__fakes.operate(driver, op)`: a hand on the device (a control moved, a track chosen), sent as it sends it.
// - `window.__fakes.emit(driver, bytes)`: what the device sends that its model doesn't (its sequencer's notes, its clock).
// - `window.__fakes.state(driver)`, `window.__fakes.sounding(driver)`: what it holds, and its outputs sounding.
// A vitest takes a model as a `Link` with `modelLink` (src/core/devices/model.ts).
export function fakeMidi(devices) {
  const sent = (window.__sent = []);
  const log = [];
  const listeners = new Map();
  const now = () => new Date().toISOString();
  const models = new Map();
  // each device's replies after its `latency` (5 ms by default), at once on a microtask where it is 0
  const latency = new Map(devices.map((d) => [d.driver, d.latency ?? 5]));
  const deliver = (driver, emitted) => {
    const go = () => {
      for (const e of emitted) for (const [l, id] of listeners) if (id === `in:${driver}:${e.port}`) l({ data: new Uint8Array(e.bytes), timeStamp: performance.now() });
    };
    const ms = latency.get(driver) ?? 5;
    if (ms) setTimeout(go, ms);
    else queueMicrotask(go);
  };
  // the models made from core on the first request, as the app loads it
  let made;
  const ready = () =>
    (made ??= (async () => {
      const core = await import('/src/core/devices/index.ts');
      for (const { driver, options } of devices) {
        const d = core.driverOf(driver);
        const model = d && core.modelOf(d, options);
        if (!model) throw new Error(`no model for ${driver}`);
        models.set(driver, model);
      }
    })());
  const port = (id, model, p, type) => {
    const self = {
      id,
      name: p.name,
      manufacturer: p.manufacturer,
      type,
      state: 'connected',
      connection: 'open',
      addEventListener: (_t, l) => listeners.set(l, id),
      removeEventListener: (_t, l) => listeners.delete(l),
      open: async () => self,
      close: async () => self,
      clear() {},
    };
    if (type === 'output')
      self.send = (data, at) => {
        const bytes = [...data];
        sent.push(bytes);
        log.push({ to: p.name, bytes, at: at ?? performance.now() });
        deliver(model.driver, model.receive(bytes, p.id, now()));
      };
    return self;
  };
  const of = (driver) => {
    const m = models.get(driver);
    if (!m) throw new Error(`no fake ${driver}`);
    return m;
  };
  window.__fakes = {
    log,
    operate: (driver, op) => deliver(driver, of(driver).operate(op, now())),
    emit: (driver, bytes) => {
      const m = of(driver);
      deliver(driver, [{ port: m.ports.find((p) => p.spoken).id, bytes }]);
    },
    state: (driver) => of(driver).state,
    sounding: (driver) => of(driver).sounding(),
  };
  let access;
  navigator.requestMIDIAccess = async () => {
    await ready();
    if (access) return access;
    const inputs = new Map();
    const outputs = new Map();
    for (const m of models.values())
      for (const p of m.ports) {
        inputs.set(`in:${m.driver}:${p.id}`, port(`in:${m.driver}:${p.id}`, m, p, 'input'));
        outputs.set(`out:${m.driver}:${p.id}`, port(`out:${m.driver}:${p.id}`, m, p, 'output'));
      }
    access = { inputs, outputs, sysexEnabled: true, onstatechange: null, addEventListener() {}, removeEventListener() {} };
    return access;
  };
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
}

/** The Circuit Tracks as the runs have it: Synth 1 holding Wobble Bass, Synth 2 Glass Pad. */
export const CIRCUIT_TRACKS = [{ driver: 'circuit-tracks', options: { patchNames: ['Wobble Bass', 'Glass Pad'] } }];

/** A sound's PCM for a model's options: s16 little-endian, a ramp, so every byte is known. */
export const ramp = (frames, step) => {
  const pcm = new Uint8Array(frames * 2);
  const view = new DataView(pcm.buffer);
  for (let i = 0; i < frames; i++) view.setInt16(i * 2, (i * step) % 30000, true);
  return [...pcm];
};

/** In the page: the EP-133's TE file commands sent (`window.__ep.ops`), its notes, and what else was sent with its time. */
export function ep133Sent() {
  const file = (b) => b[0] === 0xf0 && b[1] === 0 && b[2] === 0x20 && b[3] === 0x76 && b[8] === 5;
  Object.defineProperty(window, '__ep', {
    get: () => ({
      ops: window.__sent.filter(file).map((b) => Uint8Array.from(b)),
      notes: window.__sent.filter((b) => (b[0] & 0xf0) === 0x90),
      sent: window.__fakes.log.filter((m) => m.bytes[0] !== 0xf0).map((m) => ({ data: m.bytes, at: m.at })),
    }),
  });
}
