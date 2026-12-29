/**
 * This computer as a device (cell-universe#80): the `local` driver, the one node `computer` of every setup. Its jacks are
 * its USB sockets, where the devices with drivers of their own plug in, and its own audio interfaces: the built-in
 * speaker and microphone, and any USB interface no other driver claims, each a device page of the soundcard's
 * (decision 046) folded into it as its ports, so a setup draws one computer and no soundcard wired to it by USB. What it
 * knows is this machine's, kept in this browser.
 */
import {
  BROWSER_SYNTH_ENGINE,
  RECORDS_INTO_LIBRARY,
  CELLS_ENGINE,
  SAMPLES_ENGINE,
  SEED_SCORE_PAGES,
  implementsEngine,
  inp,
  jack,
  outp,
  stackOf,
  streamKey,
  type Driver,
  type Hardware,
  type Host,
  type Jack,
  type Layer,
} from '../sdk';

/** The computer the app runs on: what reaches it over USB, both ways, and nothing passed through it. */
export const COMPUTER_JACKS: readonly Jack[] = [
  jack('usb', 'USB', 'USB', [inp('midi'), inp('audio'), outp('midi'), outp('audio')], 'the browser: Web MIDI and Web Audio', { usb: true }),
];

/** What no layer changes: the computer as a box, always here, its jacks its USB sockets and its own interfaces' places. */
const LOCAL_HARDWARE: Hardware = {
  id: 'local',
  name: 'This computer',
  maker: 'Local',
  title: 'This computer',
  host: true,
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
};

/**
 * What this computer does, a layer each (decision 149): its own interfaces as ports, playing on the output
 * chosen, saying who chooses it, leading or following a clock, playing its engines'
 * voices, recording takes. The clock gives the driver its clock, so
 * a setup's clock paths read the computer as any device; the keys, the recorder and the engines it hosts are the app's
 * still, each a layer of its own as it moves here.
 */
export const LOCAL_LAYERS: readonly Layer[] = [
  {
    id: 'interfaces',
    capability: {
      what: 'Its own audio interfaces and MIDI ports as its ports',
      tier: 'read',
      standing: 'done',
      needs: ['audio-in'],
      via: 'the soundcard’s device pages folded into it (cell-universe#80), the ports no device speaks for (decision 167)',
    },
    gives: {
      unclaimed: {
        audio: 'the audio interfaces the browser lists that only the soundcard claims (decisions 046 and 078)',
        midi: 'the MIDI ports Web MIDI lists that no device found speaks for: Midi Through, a program’s virtual port (decision 167)',
      },
    },
  },
  {
    id: 'output',
    capability: {
      what: 'Plays what the app plays, on the output chosen in this browser',
      tier: 'read',
      standing: 'done',
      needs: ['audio-out-choice'],
      via: 'Web Audio, AudioContext.setSinkId (decision 046)',
    },
    gives: { output: { chosen: 'in this browser, by the output’s name', seen: 'Web Audio, AudioContext.setSinkId (decision 046)' } },
  },
  {
    id: 'output-routing',
    requires: ['output'],
    capability: {
      what: 'Says who chooses its output, the app or the system, and which devices online may be playing it',
      tier: 'read',
      standing: 'done',
      via: 'the outputs the browser lists, and the drivers’ USB jacks (decision 046)',
    },
    gives: {},
  },
  {
    id: 'clock',
    capability: {
      what: 'Leads a run on its own clock, sent over USB to the devices that follow it, or follows one a device sends it',
      tier: 'read',
      standing: 'done',
      needs: ['midi'],
      via: 'the app’s run (decision 095), the clock heard back (decision 106)',
    },
    gives: {
      clock: {
        takes: { jacks: ['usb'], seen: 'the app follows a clock heard on any MIDI input (decision 106)' },
        sends: { jacks: ['usb'], passes: false, seen: 'the app sends its own clock while it leads, never one it follows (decision 080)' },
        runs: { follows: true, seen: 'the app follows Start, Continue and Stop with Song Position (decision 106)' },
        leads: { seen: 'the app’s own run, started, stopped and continued with Song Position (decision 095)' },
      },
    },
  },
  // the engines it implements (decision 155), each a layer: the code that renders its voices here
  implementsEngine(CELLS_ENGINE),
  implementsEngine(BROWSER_SYNTH_ENGINE),
  implementsEngine(SAMPLES_ENGINE),
  // the scores its voices are auditioned with, brought to a library (#272)
  {
    id: 'auditions',
    capability: { what: 'Brings scores its voices are auditioned with', tier: 'read', standing: 'done', via: 'the seed’s scores in A minor at 120 BPM (decision 049)' },
    gives: { brings: SEED_SCORE_PAGES },
  },
  {
    id: 'takes',
    capability: { what: 'Records takes from its inputs', tier: 'read', standing: 'done', needs: ['audio-in'], via: 'getUserMedia and the recorder worker (decision 024)' },
    gives: { recorder: { onto: RECORDS_INTO_LIBRARY, format: 'WAV, a recording each take', seen: 'the sample and background recorders (decisions 024 and 088)' } },
  },
  // MIDI routed through it from any port to any other, as a setup's patch crosses them (decision 095)
  {
    id: 'patchbay',
    capability: {
      what: 'Routes MIDI from any port to any other, as the setup’s patch crosses them',
      tier: 'read',
      standing: 'done',
      needs: ['midi'],
      via: 'webmidi’s matrix (decisions 095 and 106)',
    },
    gives: { patchbay: { midi: 'Web MIDI: what comes in on an input passed on to the outputs the patch crosses, on the channels it names (decision 095)' } },
  },
  // the library kept here: its home in this browser, the folder or space mirroring it, the repositories it reads
  {
    id: 'library',
    capability: {
      what: 'Keeps the library: its home, its mirror, the repositories it reads',
      tier: 'read',
      standing: 'done',
      via: 'OPFS, a folder (decision 015) or a SilverBullet space (decision 060), repositories (decision 040)',
    },
    gives: { library: { seen: 'the app’s own storage (decisions 015, 040 and 060)' } },
  },
  // its inside (decision 196): what a setup plays through it, so its Stage is drawn from the setup the app runs on
  {
    id: 'stage',
    capability: {
      what: 'Plays a setup’s live parts through their chains, its mix and its main chain',
      tier: 'read',
      standing: 'done',
      via: 'the setup’s own parts and mix (decision 184), drawn as every device’s inside is (decision 196)',
    },
    gives: {
      stage: {
        filled: 'setup',
        sources: [],
        parts: [],
        main: [],
        to: [streamKey('usb', outp('audio'))],
        seen: 'decision 184: its parts, their chains and the mix kept in the setup the app runs on',
      },
    },
  },
  // its keys played on screen (decision 106), into its engines' voices or a device's (decision 150)
  {
    id: 'keys',
    capability: { what: 'Plays its keys into a voice of its own or a device’s', tier: 'read', standing: 'done', via: 'webmidi’s Keys, the play widget (decision 160)' },
    gives: {
      tools: [
        { id: 'keys', label: 'Setup', group: 'control', icon: 'instrument', roles: ['control'], hint: 'its keys played in full, into the voice chosen beside them (decision 181)' },
      ],
    },
  },
];

export const LOCAL_DRIVER: Driver = stackOf(LOCAL_HARDWARE, LOCAL_LAYERS);

/** Whether a device is one of this computer's own audio interfaces: its driver claims only what no other driver does (the soundcard). */
export const isOwnInterface = (driver: Driver | undefined): boolean => !!driver?.fallback;

/** Whether a device of this driver can play what the computer sends it over USB: a USB jack taking audio, in any mode. */
export const playsFromUsb = (driver: Driver): boolean =>
  (driver.jacks ?? []).some((j) => j.usb && j.modes.some((m) => m.streams.some((s) => s.signal === 'audio' && s.direction === 'in')));

/**
 * Who chooses where the app's sound goes (decision 046): the app, from the outputs the browser lists by name; the
 * system, where the browser can't send a context elsewhere or lists none of its own (Chrome for Android lists only its
 * `default`, seen on the owner's tablet, 2026-12-07); unknown while the browser keeps their names back.
 */
export interface OutputRouting {
  readonly by: 'app' | 'system' | 'unknown';
  /** The devices online that could be playing it, the system's choice among them unseen: those that play from USB. */
  readonly candidates: readonly string[];
  /** The state in words, one sentence each, for where the output is chosen. */
  readonly words: readonly string[];
}

const list = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/**
 * The routing of the app's output, from this browser, what it lists (its outputs named, or listed unnamed) and the
 * devices online by their titles and drivers. Android plays through one USB interface at a time where they are alike
 * (AOSP's "Combined audio device routing"); on the owner's tablet the EP-133 took it from the L6max (2026-12-07).
 */
export function outputRouting(
  host: Pick<Host, 'apis' | 'platform'>,
  listed: { readonly outputs: number; readonly unnamed: boolean },
  online: readonly { readonly title: string; readonly driver: Driver }[],
): OutputRouting {
  const candidates = [...new Set(online.filter((d) => d.driver.id !== LOCAL_DRIVER.id && playsFromUsb(d.driver)).map((d) => d.title))];
  const by = !host.apis['audio-out-choice'] ? 'system' : listed.unnamed ? 'unknown' : listed.outputs ? 'app' : 'system';
  if (by !== 'system') return { by, candidates, words: [] };
  const android = /android/i.test(host.platform);
  const words = [
    !host.apis['audio-out-choice']
      ? 'The system chooses the output, not the app: this browser can’t send its sound elsewhere.'
      : android
        ? 'Android chooses the output, not the app: Chrome there lists only the system’s default.'
        : 'The system chooses the output, not the app: this browser lists none of its own.',
  ];
  if (candidates.length > 1) {
    words.push(`${list(candidates)} each take audio over USB; the system plays through one of them, and the app can’t see which.`);
    words.push(
      android
        ? 'Android plays through one USB interface at a time: to hear another, switch off or unplug the one playing.'
        : 'To hear another, choose it as the system’s output, or unplug the one playing.',
    );
  } else if (candidates.length === 1) {
    words.push(`${candidates[0]} takes audio over USB, so the system may play through it, or through its own speaker.`);
  }
  return { by, candidates, words };
}
