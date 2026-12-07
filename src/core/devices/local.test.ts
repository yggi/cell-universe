import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER, EP_133_DRIVER, GENERIC_MIDI_DRIVER, LIVETRAK_L6MAX_DRIVER, LOCAL_DRIVER, outputRouting, playsFromUsb, type HostApi } from './index';

const apis = (choice: boolean) => ({ 'audio-out-choice': choice }) as Record<HostApi, boolean>;
const android = { apis: apis(true), platform: 'Android' };
const both = [
  { title: 'LiveTrak L6max', driver: LIVETRAK_L6MAX_DRIVER },
  { title: 'EP-133', driver: EP_133_DRIVER },
  { title: 'Circuit Tracks', driver: CIRCUIT_TRACKS_DRIVER },
];

describe('who chooses the output (decision 046)', () => {
  it('knows which drivers play from USB by their jacks', () => {
    expect(playsFromUsb(EP_133_DRIVER)).toBe(true);
    expect(playsFromUsb(LIVETRAK_L6MAX_DRIVER)).toBe(true);
    expect(playsFromUsb(CIRCUIT_TRACKS_DRIVER)).toBe(false);
    expect(playsFromUsb(GENERIC_MIDI_DRIVER)).toBe(false);
  });

  it('leaves it to the app where the browser lists named outputs', () => {
    const r = outputRouting({ apis: apis(true), platform: 'Linux' }, { outputs: 3, unnamed: false }, both);
    expect(r).toEqual({ by: 'app', candidates: ['LiveTrak L6max', 'EP-133'], words: [] });
  });

  it('does not know while the browser keeps the names back', () => {
    expect(outputRouting(android, { outputs: 0, unnamed: true }, both).by).toBe('unknown');
  });

  it('says Android chooses, and that it plays through one of two USB interfaces', () => {
    const r = outputRouting(android, { outputs: 0, unnamed: false }, both);
    expect(r.by).toBe('system');
    expect(r.candidates).toEqual(['LiveTrak L6max', 'EP-133']);
    expect(r.words[0]).toMatch(/^Android chooses/);
    expect(r.words[1]).toMatch(/^LiveTrak L6max and EP-133 each take audio over USB/);
    expect(r.words[2]).toMatch(/one USB interface at a time/);
  });

  it('says the system chooses where the browser cannot send elsewhere, one candidate or none', () => {
    const one = outputRouting({ apis: apis(false), platform: 'macOS' }, { outputs: 2, unnamed: false }, [both[1]!, { title: 'This computer', driver: LOCAL_DRIVER }]);
    expect(one.by).toBe('system');
    expect(one.words).toEqual([
      'The system chooses the output, not the app: this browser can’t send its sound elsewhere.',
      'EP-133 takes audio over USB, so the system may play through it, or through its own speaker.',
    ]);
    expect(outputRouting(android, { outputs: 0, unnamed: false }, []).words).toHaveLength(1);
  });
});
