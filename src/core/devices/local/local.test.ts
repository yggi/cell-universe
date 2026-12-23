import { describe, expect, it } from 'vitest';
import { COMPUTER, endTitle, hostLeads, isHost } from '../../format/library';
import {
  CIRCUIT_TRACKS_DRIVER,
  CELLS_ENGINE,
  DRIVERS,
  engineHold,
  DRIVER_PACKAGES,
  EP_133_DRIVER,
  GENERIC_MIDI_DRIVER,
  HOST_APIS,
  LIVETRAK_L6MAX_DRIVER,
  LOCAL_DRIVER,
  LOCAL_LAYERS,
  outputRouting,
  playsFromUsb,
  SAMPLES_ENGINE,
  stageProblems,
  unmet,
  driverRoles,
  foundByPorts,
  RECORDS_INTO_LIBRARY,
  rendersHere,
  toolsOf,
  type HostApi,
} from '../index';
import { SEED_PAGES } from '../../seed';
import { seedFilesOnce, sha256 } from '../../../../tools/seed-files';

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

describe('what a capability needs of this browser (cell-universe#80)', () => {
  const host = (has: Partial<Record<HostApi, boolean>>) => ({
    apis: { ...Object.fromEntries(HOST_APIS.map((a) => [a, false])), ...has } as Record<HostApi, boolean>,
    browser: 'Safari 18',
    platform: 'macOS',
    touch: false,
  });

  it('names what Safari lacks for a MIDI device, and nothing for a file', () => {
    const [live] = CIRCUIT_TRACKS_DRIVER.capabilities;
    expect(unmet(live!.needs, host({ 'audio-in': true }))).toEqual(['Web MIDI']);
    const packs = CIRCUIT_TRACKS_DRIVER.capabilities.find((c) => c.what === 'Packs read into the library')!;
    expect(unmet(packs.needs, host({}))).toEqual([]);
  });

  it('says every done capability that reaches a device by MIDI needs it', () => {
    for (const d of DRIVERS)
      for (const c of d.capabilities)
        if (c.standing === 'done' && /SysEx|Note On|Control Change|Universal Device Inquiry|Programmer|ep133-sysex|MIDI log|CCs/.test(c.via))
          expect(c.needs, `${d.name}: ${c.what}`).toContain('midi');
  });
});

describe('this computer as a package (decision 149)', () => {
  it('is listed as a package, the computer itself, and leads or follows a clock over USB', () => {
    expect(DRIVER_PACKAGES.map((p) => p.id)).toContain('local');
    expect(DRIVERS.filter((d) => d.host)).toEqual([LOCAL_DRIVER]);
    expect(LOCAL_DRIVER.clock?.sends).toMatchObject({ jacks: ['usb'], passes: false });
    expect(LOCAL_DRIVER.clock?.takes?.jacks).toEqual(['usb']);
    expect(LOCAL_DRIVER.capabilities.map((c) => c.what)).toHaveLength(13);
  });

  it('has a stage a setup fills, naming nothing of its own (decision 196)', () => {
    const s = LOCAL_DRIVER.stage!;
    expect([s.filled, s.parts, s.main]).toEqual(['setup', [], []]);
    expect(stageProblems({ ...LOCAL_DRIVER, stage: { ...s, main: [{ id: 'echo', label: 'Echo' }] } })).toEqual(['its stage is filled by a setup and names some of its own']);
    expect(stageProblems({ ...LOCAL_DRIVER, stage: { ...s, filled: undefined } as never })).toEqual(['its stage has nothing in it']);
  });

  it('gives its pages as facts any driver may give, not as the app’s exceptions (decision 167)', () => {
    expect(LOCAL_DRIVER.unclaimed?.audio).toBeTruthy();
    expect(LOCAL_DRIVER.unclaimed?.midi).toBeTruthy();
    expect(LOCAL_DRIVER.output?.chosen).toBeTruthy();
    expect(LOCAL_DRIVER.patchbay?.midi).toBeTruthy();
    expect(LOCAL_DRIVER.library).toBeTruthy();
    expect(LOCAL_DRIVER.clock?.leads).toBeTruthy();
    expect(LOCAL_DRIVER.recorder?.onto).toBe(RECORDS_INTO_LIBRARY);
    expect(toolsOf(LOCAL_DRIVER).map((t) => t.id)).toEqual(['keys']);
    expect(rendersHere(LOCAL_DRIVER)).toBe(true);
    expect(foundByPorts(LOCAL_DRIVER)).toBe(false);
    // its roles from those facts: an interface by its own interfaces, a recorder into the library
    expect(driverRoles(LOCAL_DRIVER).map((r) => r.role)).toEqual(expect.arrayContaining(['sequencer', 'interface', 'control', 'recorder']));
    // and no other driver leads a run of its own, renders here or holds what no driver claims
    const others = DRIVERS.filter((d) => !d.host);
    expect(others.filter((d) => d.clock?.leads || d.unclaimed || d.output || d.patchbay || d.library || rendersHere(d)).map((d) => d.id)).toEqual([]);
    const packaged = new Set(DRIVER_PACKAGES.map((p) => p.id));
    expect(others.filter((d) => packaged.has(d.id) && !foundByPorts(d)).map((d) => d.id)).toEqual([]);
  });
});

describe('this computer, named in one place (decision 149)', () => {
  const titles: Record<string, string> = { 'devices/ep-133': 'EP-133' };
  it('is the end `computer`, said as This computer, and a clock it leads is narrowed to one that is there', () => {
    expect([isHost(COMPUTER), isHost('devices/ep-133'), isHost(undefined)]).toEqual([true, false, false]);
    expect(endTitle(COMPUTER, (n) => titles[n])).toBe('This computer');
    expect(endTitle(COMPUTER, (n) => titles[n], true)).toBe('this computer');
    expect(endTitle('devices/ep-133', (n) => titles[n])).toBe('EP-133');
    expect(endTitle('devices/gone', (n) => titles[n])).toBe('gone');
    expect([hostLeads({ leader: COMPUTER }), hostLeads({ leader: 'devices/ep-133' }), hostLeads(undefined)]).toEqual([true, false, false]);
  });
});

describe('this computer’s engines (decisions 149 and 155)', () => {
  it('implements cells, its synth and its samples, a layer each, and no planned cells driver is left', () => {
    expect(LOCAL_DRIVER.engines).toEqual(['cells', 'browser-synth', 'samples']);
    expect(LOCAL_DRIVER.engines.map((e) => engineHold(LOCAL_DRIVER, e))).toEqual(['implementation', 'implementation', 'implementation']);
    expect(LOCAL_LAYERS.filter((l) => l.id.startsWith('engine:')).map((l) => l.id)).toEqual(['engine:cells', 'engine:browser-synth', 'engine:samples']);
    expect(DRIVERS.some((d) => d.id === 'cells')).toBe(false);
  });

  it('takes a page of cells as a voice: an instrument pitched, a kit drums, a processor passing notes on', () => {
    const page = (kind: string, tags: string[] = [], engine?: string) => ({ kind, tags, engine, cells: 'x' }) as never;
    expect(CELLS_ENGINE.voice?.(page('instrument'))).toBe('pitched');
    expect(CELLS_ENGINE.voice?.(page('instrument', ['drums']))).toBe('drums');
    expect(CELLS_ENGINE.voice?.(page('processor', [], 'cells'))).toBe('passed');
    expect(CELLS_ENGINE.voice?.(page('processor', [], 'arpeggiator'))).toBeUndefined();
    expect(CELLS_ENGINE.voice?.({ kind: 'instrument', tags: [] } as never)).toBeUndefined();
  });
});

describe('what this computer brings to a library (#272)', () => {
  it('is the seed: its engines’ pages (cells’ instruments, processors and pieces; the samples’ recordings) and its audition scores', async () => {
    const names = (LOCAL_DRIVER.brings ?? []).map((b) => b.name);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual(SEED_PAGES.map((p) => p.name).sort());
    for (const b of CELLS_ENGINE.brings ?? []) expect(names).toContain(b.name);
    expect(SAMPLES_ENGINE.brings?.every((b) => b.name.startsWith('recordings/'))).toBe(true);
    // (the seed's files are exactly those its pages bring)
    const files = (await seedFilesOnce()).map((f) => f.path);
    const brought = (await Promise.all((LOCAL_DRIVER.brings ?? []).map((b) => b.files({ sha256, taken: '' })))).flat().map((f) => f.path);
    expect([...brought].sort()).toEqual([...files].sort());
  });
});
