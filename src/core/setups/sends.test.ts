import { describe, expect, it } from 'vitest';
import type { Route } from '../format/library';
import { sendReturnOf } from './sends';

const isInterface = (n: string) => n === 'devices/l6max';

describe('a device as a stage of audio', () => {
  it('is sent out and taken back on the channels its routes name, through one interface', () => {
    const routes: Route[] = [
      { from: 'devices/l6max', to: 'devices/zoom', signal: 'audio', channels: { out: [4, 3] } },
      { from: 'devices/zoom', to: 'devices/l6max', signal: 'audio', channels: { in: [5, 6] } },
      { from: 'devices/ct', to: 'devices/zoom', signal: 'midi' },
    ];
    expect(sendReturnOf(routes, 'devices/zoom', 'MS-70CDR', isInterface)).toEqual({ via: 'devices/l6max', out: [3, 4], in: [5, 6] });
  });

  it('takes a jack’s first pair where a route names no channels', () => {
    const routes: Route[] = [
      { from: 'devices/l6max', to: 'devices/zoom', signal: 'audio' },
      { from: 'devices/zoom', to: 'devices/l6max', signal: 'audio' },
    ];
    expect(sendReturnOf(routes, 'devices/zoom', 'MS-70CDR', isInterface)).toEqual({ via: 'devices/l6max', out: [1, 2], in: [1, 2] });
  });

  it('says why where a way out or back is missing', () => {
    expect(sendReturnOf([], 'devices/zoom', 'MS-70CDR', isInterface)).toHaveProperty('why');
    const out: Route[] = [{ from: 'devices/l6max', to: 'devices/zoom', signal: 'audio' }];
    expect(sendReturnOf(out, 'devices/zoom', 'MS-70CDR', isInterface)).toEqual({ why: expect.stringContaining('comes back') });
    // (a device into the pedal is no send of this computer's)
    const device: Route[] = [
      { from: 'devices/ct', to: 'devices/zoom', signal: 'audio' },
      { from: 'devices/zoom', to: 'devices/ct', signal: 'audio' },
    ];
    expect(sendReturnOf(device, 'devices/zoom', 'MS-70CDR', isInterface)).toHaveProperty('why');
  });
});
