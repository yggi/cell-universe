/**
 * The Circuit Tracks' patches and projects, chosen by program change (Programmer's Reference Guide v3 p. 10, read, not
 * yet run here): programs 0–63 on a synth's channel load its patch 1–64, and on the project channel (16) load project
 * 1–64. Loading replaces what is playing: an edit not saved on the device is lost, so the app asks first (decision 022).
 */
import type { Caution, ProgramSelect } from '../remote-control';

const PROJECT_CHANNEL = 16;

export const CIRCUIT_PROGRAMS = {
  programs(ch: Readonly<Record<string, number>>): ProgramSelect[] {
    return [
      { id: 'synth1', label: 'Synth 1 patch', channel: ch.synth1!, count: 64, note: 'loads the patch saved in that slot (p. 10)' },
      { id: 'synth2', label: 'Synth 2 patch', channel: ch.synth2!, count: 64, note: 'loads the patch saved in that slot (p. 10)' },
      { id: 'project', label: 'Project', channel: PROJECT_CHANNEL, count: 64, note: 'loads the project saved in that slot (p. 10)' },
    ];
  },
  cautions(ch: Readonly<Record<string, number>>): Caution[] {
    const on = (channel: number) => (d: ArrayLike<number>) => d.length === 2 && d[0] === (0xc0 | (channel - 1));
    return [
      {
        id: 'circuit-patch',
        says: 'Loading a patch replaces the one the synth is playing: changes to it not saved on the Circuit Tracks are lost.',
        matches: (d) => on(ch.synth1!)(d) || on(ch.synth2!)(d),
      },
      {
        id: 'circuit-project',
        says: 'Loading a project replaces the whole project playing: anything not saved on the Circuit Tracks is lost.',
        matches: on(PROJECT_CHANNEL),
      },
    ];
  },
};
