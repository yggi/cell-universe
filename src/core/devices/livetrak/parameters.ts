/**
 * The LiveTraks' parameters with their aspect (cell-universe#62, step 1). What a CC sets comes from the model's default
 * map (`mixer.ts`, decision 055): sound, except the USB 1/2 and 3/4 buttons, which change flow. Lit, a button puts the
 * computer's two channels in place of a jack, which is that jack's mode in a setup (`jacks.ts`). Its scene is a program
 * change that recalls a set. What only its menus or ZOOM L6 Editor set is in `settings.ts`.
 */
import type { DeviceParameter } from '../sdk';
import { EFFECT_SETTINGS, AUXES } from './settings';
import { LIVETRAK_MIXER, type LiveTrakMixer } from './mixer';

/** INPUT n's jack mode the USB buttons select: lit, the computer's pair in its place; off, its own jack. */
const usbFeed = (mix: LiveTrakMixer, param: 'usb-1-2' | 'usb-3-4') => {
  const n = mix.model.usbFeeds[param === 'usb-1-2' ? 0 : 1];
  return [
    { jack: `input-${n}`, mode: param, at: [64, 127] as const },
    { jack: `input-${n}`, mode: 'input', at: [0, 63] as const },
  ];
};

/** What a model's mixer is set by over MIDI: its map's controls and its scenes. */
export function mixerParameters(mix: LiveTrakMixer): DeviceParameter[] {
  const M = `${mix.model.manual}, read 2026-12-06`;
  return [
    ...mix.controls.map((c): DeviceParameter => {
      const flow = c.param === 'usb-1-2' || c.param === 'usb-3-4';
      return {
        id: c.id,
        name: c.name,
        aspect: flow ? 'flow' : 'sound',
        domain: c.toggle
          ? { kind: 'switch', on: 64 }
          : c.param === 'efx-type'
            ? { kind: 'choice', choices: mix.effects.map((e) => ({ from: e.from, label: e.name })) }
            : { kind: 'range', lo: 0, hi: 127 },
        address: { kind: 'cc', part: LIVETRAK_MIXER.id, number: c.cc },
        ...(flow ? { selects: usbFeed(mix, c.param as 'usb-1-2' | 'usb-3-4') } : {}),
        seen: `${mix.seen}${flow ? `; ${M}: "USB 1/2" and "USB 3/4" buttons` : ''}`,
      };
    }),
    {
      id: 'scene',
      name: 'SCENE',
      aspect: 'sound',
      domain: { kind: 'choice', choices: mix.scenes.map((s) => ({ from: s.program, label: s.label })) },
      address: { kind: 'program', part: LIVETRAK_MIXER.id },
      recalls: true,
      // a scene holds the effects' knobs and where the AUX sends are taken too (the L6max's manual, p. 68)
      recallsMenus: [...EFFECT_SETTINGS.map((e) => e.id), ...AUXES.flatMap((a) => mix.strips.map((n) => `aux-${a}-point-${n}`))],
      seen: `${M}: MIDI implementation chart, Program Change for scenes A–C${mix.scenes.some((s) => !s.stated) ? "; D's 3 not stated, sent as the next (decision 056, cell-universe#60)" : ''}`,
    },
  ];
}
