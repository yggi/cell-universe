// A tap for a vendor's own web tool (decision 025): a script a person pastes into the browser's console on the tool's
// page (Novation Components, Teenage Engineering's sample tool), which records what the tool sends to the device and what
// the device answers, then saves it as a `midi-trace/1` file for the library to import. It only listens: the tool's
// sends go out as they would, unchanged; nothing is sent by the tap. Decision 004's third tier needs exactly this
// recording before a driver may write what the tool writes.
import { TRACE_SCHEMA } from '../core';

/** The script, as text to copy: one expression, its state on `window.midiTrace` (`save()`, `stop()`, `count()`). */
export function tapScript(): string {
  return `(() => {
  const t0 = performance.now();
  const messages = [];
  const hex = (d) => Array.from(d, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
  const at = (time) => Math.round(((time ?? performance.now()) - t0) * 10) / 10;
  const proto = MIDIOutput.prototype;
  const send = proto.send;
  proto.send = function (data, timestamp) {
    messages.push({ t: at(timestamp && timestamp > t0 ? timestamp : undefined), dir: 'tx', port: this.name || this.id, hex: hex(data) });
    return send.call(this, data, timestamp);
  };
  const heard = [];
  navigator.requestMIDIAccess({ sysex: true }).then((access) => {
    const follow = () => {
      for (const input of access.inputs.values()) {
        if (heard.some((h) => h.input === input)) continue;
        const handler = (e) => messages.push({ t: at(e.timeStamp), dir: 'rx', port: input.name || input.id, hex: hex(e.data) });
        input.addEventListener('midimessage', handler);
        heard.push({ input, handler });
      }
    };
    follow();
    access.addEventListener('statechange', follow);
  });
  const trace = (note) => ({
    schema: '${TRACE_SCHEMA}',
    capturedAt: new Date().toISOString(),
    app: 'tap',
    origin: location.origin + location.pathname,
    ...(note ? { note } : {}),
    messageCount: messages.length,
    messages: [...messages].sort((a, b) => a.t - b.t),
  });
  window.midiTrace = {
    count: () => messages.length,
    trace,
    stop() {
      proto.send = send;
      for (const h of heard) h.input.removeEventListener('midimessage', h.handler);
      heard.length = 0;
    },
    save(note) {
      const url = URL.createObjectURL(new Blob([JSON.stringify(trace(note), null, 1) + '\\n'], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'trace-' + new Date().toISOString().replace(/[:.]/g, '-') + '.midi-trace.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return messages.length;
    },
  };
  console.log('Recording MIDI. Do the thing in the tool, then: midiTrace.save("what I did"). midiTrace.stop() lets go.');
})();`;
}

/** The tools a tap is meant for, and what a trace from each unblocks. */
export const TAP_TOOLS = [
  { tool: 'Novation Components', device: 'Circuit Tracks', unblocks: 'sending a pack to the device without Components (its stored writes)' },
  { tool: 'Teenage Engineering’s sample tool', device: 'EP-133', unblocks: 'a sample, a sound’s settings, a layout written to the device' },
] as const;
