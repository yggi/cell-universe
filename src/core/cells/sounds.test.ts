import { readWav, writeWav } from '@yggi/cells';
import { describe, expect, it } from 'vitest';
import { FORMAT, readLibrary } from '../format/library';
import { renderCells } from './cells';
import { recordingFor, soundRefsOf } from './sounds';

const H = (c: string) => `sha256:${c.repeat(64)}`;
const lib = readLibrary(
  {
    'universe.md': `---\nformat: ${FORMAT}\n---\n`,
    'recordings/kick.md': `---\nkind: recording\ntitle: Kick\nattachment: kick.wav\nhash: ${H('a')}\n---\n`,
    'recordings/old/kick.md': `---\nkind: recording\ntitle: Old kick\nattachment: kick.wav\nhash: ${H('b')}\n---\n`,
    'recordings/snare.md': `---\nkind: recording\ntitle: Snare tight\nattachment: snare.wav\nhash: ${H('c')}\n---\n`,
    'recordings/loop.md': `---\nkind: recording\ntitle: Loop\nattachment: loop.flac\nformat: flac\nhash: ${H('d')}\n---\n`,
  },
  ['recordings/kick.wav', 'recordings/old/kick.wav', 'recordings/snare.wav', 'recordings/loop.flac'],
);
const pages = [...lib.pages.values()];

describe('the library’s recordings handed to cells', () => {
  it('reads the fixture', () => expect(lib.problems).toEqual([]));

  it('finds what a text’s voices name, each once', () => {
    expect(soundRefsOf(`&a s=sound(${H('a')}) loop=C3\n&b s=sound( snare-tight ) loop=C3\n&c s=saw\n&d s=sound(${H('a')})`)).toEqual([H('a'), 'snare-tight']);
  });

  it('finds a recording by its hash or by a name one recording alone has, and says why not', () => {
    expect((recordingFor(H('a'), pages) as { name: string }).name).toBe('recordings/kick');
    expect((recordingFor('snare-tight', pages) as { name: string }).name).toBe('recordings/snare');
    expect(recordingFor('kick', pages)).toEqual({ problem: expect.stringMatching(/names 2 recordings .*by its hash/) });
    expect(recordingFor(H('e'), pages)).toEqual({ problem: expect.stringMatching(/no recording of the library/) });
    expect(recordingFor(H('d'), pages)).toEqual({ problem: expect.stringMatching(/isn't a WAV/) });
    expect(recordingFor('https://example.org/a.wav', pages)).toEqual({ problem: expect.stringMatching(/fetched from elsewhere/) });
  });

  it('renders a voice playing a recording handed in, silent without it', () => {
    const rate = 48000;
    const tone = new Float32Array(rate / 4).map((_, i) => 0.5 * Math.sin((2 * Math.PI * 220 * i) / rate));
    const sound = readWav(writeWav([tone, tone], rate, 'float32'));
    const text = `&bar meter("4/4") step=120bpm\n&v s=sound(${H('a')}) root=C3 oneshot=1\n&n step=4n 0 ~ 7 0\n&out map=sample [&n * &v]`;
    const peak = (r: ReturnType<typeof renderCells>) => ('problem' in r ? -1 : r.channels[0].reduce((m, x) => Math.max(m, Math.abs(x)), 0));
    const heard = renderCells({ role: 'piece', text, seconds: 1, sounds: new Map([[H('a'), sound]]) });
    const silent = renderCells({ role: 'piece', text, seconds: 1 });
    expect(peak(heard)).toBeGreaterThan(0.05);
    expect(peak(silent)).toBe(0);
  });
});
