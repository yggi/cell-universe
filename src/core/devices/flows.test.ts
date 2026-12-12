import { PanelRuntime } from '@yggi/webmidi/panels';
import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER, channelsFor, isLive, MS_70CDR_DRIVER, mixerBlock } from './index';

describe('a mix as a block of the remote control (decision 142)', () => {
  it('draws the Circuit Tracks’ six tracks with controls, a pan knob and a level fader each, sending only live messages', () => {
    const block = mixerBlock(CIRCUIT_TRACKS_DRIVER, channelsFor(CIRCUIT_TRACKS_DRIVER))!;
    const r = new PanelRuntime(block.panel);
    expect(r.panel.errors).toEqual([]);
    const strips = (block.panel.children[0] as unknown as { children: { label: string }[] }).children.map((c) => c.label);
    expect(strips).toEqual(['Synth 1', 'Synth 2', 'Drum 1', 'Drum 2', 'Drum 3', 'Drum 4']);
    const sent = r.panel.controls.flatMap((c) => r.move(c.key, { x: 1 }));
    expect(sent.length).toBeGreaterThanOrEqual(12);
    expect(sent.filter((m) => !isLive(m))).toEqual([]);
    // Synth 1's level is CC 12 on the project's channel 16 (Programmer's Reference Guide v3 p. 12)
    expect(sent).toContainEqual([0xbf, 12, 127]);
  });

  it('is none for a driver with no mix', () => {
    expect(mixerBlock(MS_70CDR_DRIVER, {})).toBeUndefined();
  });
});
