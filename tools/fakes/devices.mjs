// One harness for the drivers' models (decision 112): any model on Web MIDI, for a page's init script (Playwright's
// `page.addInitScript(fakeDevices, [{ driver: 'circuit-tracks', options: { … } }])`). Each model's ports are listed as an
// input and an output of their names; what the app sends one goes to its model, and what the model sends back arrives
// on the input of that port after the device's `latency` in ms (5 by default; 0 at once, as ep133-sysex's fake answers). In the page:
// - `window.__sent`: every message the app sent, its bytes; `window.__fakes.log`: each with the port's name and the time it
//   was to go out, `{ to, bytes, at }`.
// - `window.__fakes.operate(driver, op)`: a hand on the device (a control moved, a track chosen), sent as it sends it.
// - `window.__fakes.emit(driver, bytes)`: what the device sends that its model doesn't (its sequencer's notes, its clock), on the port it is spoken to by, or `port`.
// - `window.__fakes.state(driver)`, `window.__fakes.sounding(driver)`: what it holds, and its outputs sounding;
//   `window.__fakes.voices(driver)`: its voices, each part's keys, engine and patch (its bytes an array), decision 155.
// An interface (`{ driver: 'soundcard', options: { label }, hears: [{ from, jacks? }], tone? }`) is listed by its model's
// audio label, its input a tone while a model it hears sounds on those jacks (any where none are named): at 440 Hz, or
// at the held key's pitch `cents` off with `tone: { pitch: true, cents, level }`, its gain `level` (0.5 by default).
// - `window.__fakes.plug(interface, from, on)`: that cable plugged in (as it starts) or pulled.
// A device is keyed by its `id`, else its driver.
// A vitest takes a model as a `Link` with `modelLink` (src/core/devices/model.ts).
export function fakeDevices(devices) {
  const sent = (window.__sent = []);
  const log = [];
  const listeners = new Map();
  const now = () => new Date().toISOString();
  const models = new Map();
  // each device's replies after its `latency` (5 ms by default), at once on a microtask where it is 0
  const latency = new Map(devices.map((d) => [d.id ?? d.driver, d.latency ?? 5]));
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
      for (const { id, driver, options } of devices) {
        const d = core.driverOf(driver);
        const model = d && core.modelOf(d, options);
        if (!model) throw new Error(`no model for ${driver}`);
        models.set(id ?? driver, model);
      }
    })());
  const port = (id, key, model, p, type) => {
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
        deliver(key, model.receive(bytes, p.id, now()));
        listen();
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
    operate: (driver, op) => {
      deliver(driver, of(driver).operate(op, now()));
      listen();
    },
    emit: (driver, bytes, port) => {
      const m = of(driver);
      deliver(driver, [{ port: port ?? m.ports.find((p) => p.spoken).id, bytes }]);
    },
    state: (driver) => of(driver).state,
    sounding: (driver) => of(driver).sounding(),
    voices: (driver) =>
      of(driver)
        .voices()
        .map((v) => ({ ...v, ...(v.patch ? { patch: [...v.patch] } : {}) })),
    /** A cable from a model's outputs into an interface's inputs plugged in, or pulled. */
    plug: (card, from, on = true) => {
      const c = cards.find((x) => x.key === card);
      if (!c) throw new Error(`no interface ${card}`);
      if (on) c.plugged.add(from);
      else c.plugged.delete(from);
      listen();
    },
  };

  // the interfaces: each a model listed by its audio label, its input a tone while a model cabled into it sounds
  const cards = devices
    .filter((d) => d.hears || d.audio)
    .map((d) => {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gate = ctx.createGain();
      gate.gain.value = 0;
      const dest = ctx.createMediaStreamDestination();
      osc.connect(gate).connect(dest);
      osc.start();
      return { key: d.id ?? d.driver, hears: d.hears ?? [], tone: d.tone ?? {}, plugged: new Set((d.hears ?? []).map((h) => h.from)), ctx, osc, gate, dest };
    });
  function listen() {
    for (const c of cards) {
      const source = c.hears
        .filter((h) => c.plugged.has(h.from) && models.has(h.from))
        .map((h) => {
          const m = models.get(h.from);
          const on = m.sounding();
          return (h.jacks ? h.jacks.some((j) => on.includes(j)) : on.length) ? m : undefined;
        })
        .find(Boolean);
      const t = c.ctx.currentTime;
      void c.ctx.resume();
      if (source && c.tone.pitch) {
        const key = source.pitches().at(-1) ?? 69;
        c.osc.frequency.setValueAtTime(440 * 2 ** ((key - 69 + (c.tone.cents ?? 0) / 100) / 12), t);
      }
      c.gate.gain.setValueAtTime(source ? (c.tone.level ?? 0.5) : 0, t);
    }
  }
  if (cards.length) {
    navigator.mediaDevices.enumerateDevices = async () => {
      await ready();
      return cards.flatMap((c) => {
        const label = models.get(c.key).audio[0]?.label ?? c.key;
        return [
          { deviceId: `${c.key}:in`, kind: 'audioinput', label, groupId: c.key },
          { deviceId: `${c.key}:out`, kind: 'audiooutput', label, groupId: c.key },
        ];
      });
    };
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const want = constraints?.audio?.deviceId;
      const id = want?.exact ?? want?.ideal ?? want;
      const c = cards.find((x) => `${x.key}:in` === id) ?? cards[0];
      return new MediaStream(c.dest.stream.getAudioTracks().map((t) => t.clone()));
    };
  }
  let access;
  navigator.requestMIDIAccess = async () => {
    await ready();
    if (access) return access;
    const inputs = new Map();
    const outputs = new Map();
    for (const [key, m] of models)
      for (const p of m.ports) {
        inputs.set(`in:${key}:${p.id}`, port(`in:${key}:${p.id}`, key, m, p, 'input'));
        outputs.set(`out:${key}:${p.id}`, port(`out:${key}:${p.id}`, key, m, p, 'output'));
      }
    access = { inputs, outputs, sysexEnabled: true, onstatechange: null, addEventListener() {}, removeEventListener() {} };
    return access;
  };
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
}

/** A WAV file of 48 kHz mono 16-bit, a ramp `frames` long, as a Circuit Tracks' card holds a sample: its bytes as an array. */
export const wav48 = (frames, step) => {
  const b = new Uint8Array(44 + frames * 2);
  const v = new DataView(b.buffer);
  const tag = (at, t) => [...t].forEach((c, i) => (b[at + i] = c.charCodeAt(0)));
  tag(0, 'RIFF');
  v.setUint32(4, 36 + frames * 2, true);
  tag(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 48000, true);
  v.setUint32(28, 96000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  tag(36, 'data');
  v.setUint32(40, frames * 2, true);
  for (let i = 0; i < frames; i++) v.setInt16(44 + i * 2, (i * step) % 30000, true);
  return [...b];
};

/**
 * The Circuit Tracks as the runs have it: Synth 1 holding Wobble Bass, Synth 2 Glass Pad; pack 3, Dusty, loaded, its
 * samples a kick in slot 1 and a hat in slot 8, read over its file protocol (decision 047).
 */
export const CIRCUIT_TRACKS = [
  {
    driver: 'circuit-tracks',
    options: {
      patchNames: ['Wobble Bass', 'Glass Pad'],
      pack: 2,
      packName: 'Dusty',
      samples: { 0: { file: '00_Kick.wav', bytes: wav48(2400, 37) }, 7: { file: '07_Hat.wav', bytes: wav48(600, 911) } },
    },
  },
];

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

/** A Scarlett 2i2 on the soundcard's model, hearing the Circuit Tracks' outputs while their cable is in. */
export const SCARLETT = { driver: 'soundcard', options: { label: 'Scarlett 2i2 USB' }, hears: [{ from: 'circuit-tracks', jacks: ['outputs'] }] };
