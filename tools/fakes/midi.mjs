// One harness for the drivers' models (decision 112): any model on Web MIDI, for a page's init script (Playwright's
// `page.addInitScript(fakeMidi, [{ driver: 'circuit-tracks', options: { … } }])`). Each model's ports are listed as an
// input and an output of their names; what the app sends one goes to its model, and what the model sends back arrives
// 5 ms later on the input of that port. In the page:
// - `window.__sent`: every message the app sent, its bytes; `window.__fakes.log`: each with the port's name, `{ to, bytes }`.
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
  const deliver = (driver, emitted) =>
    setTimeout(() => {
      for (const e of emitted) for (const [l, id] of listeners) if (id === `in:${driver}:${e.port}`) l({ data: new Uint8Array(e.bytes), timeStamp: performance.now() });
    }, 5);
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
      self.send = (data) => {
        const bytes = [...data];
        sent.push(bytes);
        log.push({ to: p.name, bytes });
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
