/**
 * This computer as a device (cell-universe#80): the `local` driver, the one node `computer` of every setup. Its jacks are
 * its USB sockets, where the devices with drivers of their own plug in, and its own audio interfaces: the built-in
 * speaker and microphone, and any USB interface no other driver claims, each a device page of the soundcard's
 * (decision 046) folded into it as its ports, so a setup draws one computer and no soundcard wired to it by USB. What it
 * knows is this machine's, kept in this browser.
 */
import type { Driver } from './driver';
import { COMPUTER_JACKS } from './jacks';

export const LOCAL_DRIVER: Driver = {
  id: 'local',
  name: 'This computer',
  maker: 'Local',
  title: 'This computer',
  engines: [],
  recovery: 'none needed: nothing is written to it but the library, which is the app’s own',
  ports: [],
  jacks: COMPUTER_JACKS,
  look: {
    aspect: 1.5,
    body: 'none',
    ink: '#8a93a0',
    parts: [
      { kind: 'rect', x: 12, y: 4, w: 76, h: 48, fill: '#2a2e35', round: 3 },
      { kind: 'screen', x: 16, y: 8, w: 68, h: 40 },
      { kind: 'rect', x: 2, y: 54, w: 96, h: 8, fill: '#4a505a', round: 2 },
    ],
    seen: 'a computer, any',
  },
  capabilities: [
    { what: 'Its own audio interfaces as its ports', tier: 'read', standing: 'done', via: 'the soundcard’s device pages folded into it (cell-universe#80)' },
    { what: 'Plays what the app plays, on the output chosen in this browser', tier: 'read', standing: 'done', via: 'Web Audio, AudioContext.setSinkId (decision 046)' },
    { what: 'Records takes from its inputs', tier: 'read', standing: 'done', via: 'getUserMedia and the recorder worker (decision 024)' },
  ],
};

/** Whether a device is one of this computer's own audio interfaces: its driver claims only what no other driver does (the soundcard). */
export const isOwnInterface = (driver: Driver | undefined): boolean => !!driver?.fallback;
