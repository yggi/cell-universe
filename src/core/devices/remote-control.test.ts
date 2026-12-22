// The remotes' bytes (decision 020), each written here by hand from the vendor's document, never from the code:
// Novation's Circuit Tracks Programmer's Reference Guide v3 and User Guide v3, and Teenage Engineering's EP-133 guide,
// section 14 (docs/devices.md has the pages). A status byte is the kind's high nibble and the channel less one.
import { PanelRuntime, type GroupInstance } from '@yggi/webmidi/panels';
import { describe, expect, it } from 'vitest';
import { PATCH_AT, patchMessages, PROJECT_SECTIONS, SYNTH_SECTIONS } from './circuit-tracks/parameters';
import { parameterPanel } from './parameter-panel';
import { fieldById, liveMessages } from './circuit-tracks/editor';
import { faceProblems, partsOf } from './device-face';
import { CHIPCELL_DRIVER, CHROMAFIELD_DRIVER, SOUNDPAL_DRIVER, FIFTH_DRIVER, PROTOCELL_DRIVER } from './microcell';
import {
  channelsOf,
  CIRCUIT_TRACKS_CONTROL,
  DRIVERS,
  EP_133_CONTROL,
  GENERIC_CONTROL,
  MS_70CDR_CONTROL,
  NTS_1_CONTROL,
  isLive,
  messageImpact,
  programChange,
  type RemoteControl,
  CIRCUIT_TRACKS_DRIVER,
  channelsFor,
  impactClassesOf,
  programsOf,
} from './index';

const hex = (s: string) => s.split(/\s+/).map((h) => parseInt(h, 16));
const play = (control: RemoteControl, channels: Record<string, number> = {}) => new PanelRuntime(control.panel(channels));

describe('the Circuit Tracks remote control', () => {
  it('turns a synth’s macro knobs with CC 80–87 on its channel (Programmer’s Reference Guide pp. 3, 5–8)', () => {
    const r = play(CIRCUIT_TRACKS_CONTROL);
    expect(r.move('tracks/synth1/macro1', { x: 1 })).toEqual([hex('B0 50 7F')]);
    expect(r.move('tracks/synth1/macro1', { x: 0 })).toEqual([hex('B0 50 00')]);
    expect(r.move('tracks/synth1/macro4', { x: 0.5 })).toEqual([hex('B0 53 40')]);
    expect(r.move('tracks/synth2/macro8', { x: 1 })).toEqual([hex('B1 57 7F')]);
    expect(r.move('tracks/synth2/macro5', { x: 1 })).toEqual([hex('B1 54 7F')]);
  });

  it('plays a synth’s two lower rows as Note View does: C major from middle C, 25→32 then 18→24, pad 17 as pad 32 (User Guide pp. 26–28)', () => {
    const r = play(CIRCUIT_TRACKS_CONTROL);
    const notes = (key: string) => r.panel.controls.find((c) => c.key === key)!;
    expect(notes('tracks/synth1/lower').notes).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
    expect(notes('tracks/synth1/upper').notes).toEqual([72, 74, 76, 77, 79, 81, 83, 84]);
    expect(notes('tracks/synth1/lower').labels).toEqual(['C4', 'D', 'E', 'F', 'G', 'A', 'B', 'C5']);
    expect(r.strike('tracks/synth1/lower', 60, 100)).toEqual([hex('90 3C 64')]);
    expect(r.unstrike('tracks/synth1/lower', 60)).toEqual([hex('80 3C 00')]);
    expect(r.strike('tracks/synth2/upper', 84, 127)).toEqual([hex('91 54 7F')]);
  });

  it('stands its macros as the panel does, 2 4 6 8 over 1 3 5 7, and the Master Filter as CC 74 on 16 (p. 15, p. 12)', () => {
    const r = play(CIRCUIT_TRACKS_CONTROL);
    const cell = (k: string) => r.panel.controls.find((c) => c.key === k)!.cell;
    expect([1, 2, 3, 4].map((i) => cell(`tracks/synth1/macro${i}`))).toEqual([
      { column: 2, row: 2 },
      { column: 3, row: 1 },
      { column: 4, row: 2 },
      { column: 5, row: 1 },
    ]);
    expect(r.move('tracks/synth2/filter', { x: 0 })).toEqual([hex('BF 4A 00')]);
  });

  it('strikes drums 1–4 as notes 60, 62, 64 and 65 on channel 10 (p. 11), from every drum track', () => {
    const r = play(CIRCUIT_TRACKS_CONTROL);
    expect([60, 62, 64, 65].flatMap((n, i) => r.strike(`tracks/drum2/drum${i + 1}`, n, 100))).toEqual([hex('99 3C 64'), hex('99 3E 64'), hex('99 40 64'), hex('99 41 64')]);
    expect(r.strike('tracks/drum1/drum1', 61, 100)).toEqual([]);
  });

  it('turns a drum’s documented parameters on its knobs, on the drums’ channel: drum 3 decay CC 47, drum 1 sample CC 8 over 0–63 (p. 11)', () => {
    const r = play(CIRCUIT_TRACKS_CONTROL);
    expect(r.move('tracks/drum3/macro4', { x: 1 })).toEqual([hex('B9 2F 7F')]);
    expect(r.move('tracks/drum1/macro1', { x: 1 })).toEqual([hex('B9 08 3F')]);
  });

  it('has eight tracks as the device’s buttons do, the MIDI tracks’ notes on 3 and 4 and their macros idle (User Guide p. 103)', () => {
    const r = play(CIRCUIT_TRACKS_CONTROL);
    const tracks = r.panel.children[0]!;
    expect(tracks.kind === 'group' && tracks.children.map((c) => c.key)).toEqual(
      ['synth1', 'synth2', 'midi1', 'midi2', 'drum1', 'drum2', 'drum3', 'drum4'].map((t) => `tracks/${t}`),
    );
    expect(r.strike('tracks/midi2/lower', 60, 100)).toEqual([hex('93 3C 64')]);
    expect(r.move('tracks/midi1/macro1', { x: 1 })).toEqual([]);
  });

  it('stands its face as the device does: eight track buttons choosing each track’s knobs and pads, on its channel', () => {
    const face = CIRCUIT_TRACKS_CONTROL.face!({ synth2: 6 });
    expect(faceProblems(face)).toEqual([]);
    expect(face.choices.map((c) => c.label)).toEqual(['Synth 1', 'Synth 2', 'MIDI 1', 'MIDI 2', 'Drum 1', 'Drum 2', 'Drum 3', 'Drum 4']);
    expect(partsOf(face, 'drum2')).toEqual(['drum2-knobs', 'drum2-pads']);
    const faces = face.parts;
    expect(Object.keys(faces)).toHaveLength(16);
    const knobs = new PanelRuntime(faces['synth2-knobs']!);
    expect(knobs.move('macro1', { x: 1 })).toEqual([hex('B5 50 7F')]);
    expect(knobs.move('filter', { x: 0 })).toEqual([hex('BF 4A 00')]);
    expect(new PanelRuntime(faces['drum4-pads']!).strike('drum4', 65, 100)).toEqual([hex('99 41 64')]);
    for (const p of Object.values(faces)) expect(new PanelRuntime(p).panel.errors).toEqual([]);
  });

  it('takes the channels set, 1–15, each part its default otherwise (User Guide p. 103)', () => {
    expect(channelsOf(CIRCUIT_TRACKS_CONTROL)).toEqual({ synth1: 1, synth2: 2, midi1: 3, midi2: 4, drums: 10, project: 16 });
    expect(channelsOf(CIRCUIT_TRACKS_CONTROL, { synth1: 5, synth2: 16, drums: 0.5 })).toEqual({ synth1: 5, synth2: 2, midi1: 3, midi2: 4, drums: 10, project: 16 });
    const r = play(CIRCUIT_TRACKS_CONTROL, { synth1: 5, drums: 11 });
    expect(r.move('tracks/synth1/macro1', { x: 1 })).toEqual([hex('B4 50 7F')]);
    expect(r.strike('tracks/drum1/drum1', 60, 100)).toEqual([hex('9A 3C 64')]);
  });
});

describe('the NTS-1 remote control', () => {
  it('stands its face as the unit does: its section buttons choosing the knobs beside them, VOLUME and its keys below (decision 047)', () => {
    const face = NTS_1_CONTROL.face!({ 'nts-1': 5 });
    expect(faceProblems(face)).toEqual([]);
    expect(face.choices.map((c) => c.id)).toEqual(['osc', 'filter', 'eg', 'mod', 'delay', 'reverb', 'arp']);
    expect(partsOf(face, 'filter')).toEqual(['filter-knobs']);
    const knobs = new PanelRuntime(face.parts['filter-knobs']!);
    expect(knobs.move('filter/CUTOFF', { x: 1 })).toEqual([hex('B4 2B 7F')]);
    expect(new PanelRuntime(face.parts['volume']!).move('master/MASTER_VOLUME', { x: 1 })).toEqual([hex('B4 07 7F')]);
    expect(new PanelRuntime(face.parts['keys']!).strike('keys', 60, 100)).toEqual([hex('94 3C 64')]);
    for (const p of Object.values(face.parts)) expect(new PanelRuntime(p).panel.errors).toEqual([]);
  });
});

describe('the EP-133 remote control', () => {
  it('stands its face as the device does: the group buttons A–D in their column choosing the pads beside them (decision 047)', () => {
    const face = EP_133_CONTROL.face!({ ep133: 3 });
    expect(faceProblems(face)).toEqual([]);
    expect(face.areas).toEqual(['top top top top', 'left groups pads right']);
    expect(face.choices.map((c) => c.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(partsOf(face, 'C')).toEqual(['C-pads']);
    expect(new PanelRuntime(face.parts['C-pads']!).strike('pads', 60, 100)).toEqual([hex('92 3C 64')]);
    expect(new PanelRuntime(face.parts['top']!).move('x', { x: 1 })).toEqual([hex('B2 0C 7F')]);
    for (const p of Object.values(face.parts)) expect(new PanelRuntime(p).panel.errors).toEqual([]);
  });

  it('lays each group’s pads as the device does, three to a row: 7 8 9 / 4 5 6 / 1 2 3 / . 0 ENTER, a group at a time', () => {
    const r = play(EP_133_CONTROL);
    const a = r.panel.controls.find((c) => c.key === 'main/pads/A/pads')!;
    expect([a.columns, a.labels]).toEqual([3, ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'ENTER']]);
    expect(a.notes).toEqual([45, 46, 47, 42, 43, 44, 39, 40, 41, 36, 37, 38]);
    const main = r.panel.children[1] as GroupInstance;
    expect(main.children.map((c) => [c.key, c.kind === 'group' ? c.tabs : undefined])).toEqual([
      ['main/left', undefined],
      ['main/pads', 'left'],
      ['main/right', undefined],
    ]);
  });

  it('strikes a pad as its note on channel 1: groups from 36, 48, 60, 72, the pads . 0 ENTER 1 … 9 (14.1, 14.2)', () => {
    const r = play(EP_133_CONTROL);
    expect(r.strike('main/pads/A/pads', 36, 100)).toEqual([hex('90 24 64')]); // A .
    expect(r.strike('main/pads/A/pads', 38, 100)).toEqual([hex('90 26 64')]); // A ENTER
    expect(r.strike('main/pads/A/pads', 45, 100)).toEqual([hex('90 2D 64')]); // A 7
    expect(r.strike('main/pads/B/pads', 51, 100)).toEqual([hex('90 33 64')]); // B 1
    expect(r.strike('main/pads/C/pads', 68, 100)).toEqual([hex('90 44 64')]); // C 6
    expect(r.strike('main/pads/D/pads', 83, 100)).toEqual([hex('90 53 64')]); // D 9
    expect(r.unstrike('main/pads/D/pads', 83)).toEqual([hex('80 53 00')]);
  });

  it('sends vibrato on CC 1 and the sustain pedal on CC 64, 1–127 as the map writes them (14.5)', () => {
    const r = new PanelRuntime(EP_133_CONTROL.more!({}).find((m) => m.id === 'play')!.panel);
    expect(r.move('vibrato', { x: 1 })).toEqual([hex('B0 01 7F')]);
    expect(r.move('vibrato', { x: 0 })).toEqual([hex('B0 01 01')]);
    expect(r.move('sustain', { x: 1 })).toEqual([hex('B0 40 7F')]);
    expect(r.move('sustain', { x: 0 })).toEqual([hex('B0 40 01')]);
  });

  it('plays on the channel set, 1–16 (14.1)', () => {
    const r = play(EP_133_CONTROL, { ep133: 16 });
    expect(r.strike('main/pads/A/pads', 37, 100)).toEqual([hex('9F 25 64')]); // A 0
    expect(channelsOf(EP_133_CONTROL, { ep133: 17 })).toEqual({ ep133: 1 });
  });
});

describe('live control (decision 020)', () => {
  it('lets notes, control changes and program changes through (decision 022), and nothing else', () => {
    expect(isLive(hex('90 3C 64'))).toBe(true);
    expect(isLive(hex('80 3C 00'))).toBe(true);
    expect(isLive(hex('BF 50 7F'))).toBe(true);
    expect(isLive(hex('C0 05'))).toBe(true); // a program change: a patch loaded, asked first (Programmer's Reference Guide p. 10)
    expect(isLive(hex('C0 05 00'))).toBe(false);
    expect(isLive(hex('C0 80'))).toBe(false);
    expect(isLive(hex('F0 00 20 29 01 64 40 00 F7'))).toBe(false);
    expect(isLive(hex('E0 00 40'))).toBe(false);
    expect(isLive(hex('90 80 64'))).toBe(false);
  });

  it('every control of every remote control resolves, and sends only live messages', () => {
    const controls = [...new Set(DRIVERS.flatMap((d) => (d.remoteControl ? [d.remoteControl] : [])))];
    const microcell = [CHROMAFIELD_DRIVER, CHIPCELL_DRIVER, SOUNDPAL_DRIVER, FIFTH_DRIVER, PROTOCELL_DRIVER].map((d) => d.remoteControl);
    expect(controls).toEqual(expect.arrayContaining([CIRCUIT_TRACKS_CONTROL, EP_133_CONTROL, NTS_1_CONTROL, MS_70CDR_CONTROL, GENERIC_CONTROL, ...microcell]));
    expect(controls).toHaveLength(10);
    const faces = (c: (typeof controls)[number]) => (microcell.includes(c) ? Object.values(c.face!({}).parts) : []);
    for (const panel of controls.flatMap((c) => [c.panel({}), ...faces(c), ...(c.more?.({}) ?? []).map((m) => m.panel)])) {
      const r = new PanelRuntime(panel);
      expect(r.panel.errors).toEqual([]);
      const sent = r.panel.controls.flatMap((c) => [
        ...r.move(c.key, { x: 1 }),
        ...r.move(c.key, { x: 0 }),
        ...c.notes.flatMap((n) => [...r.strike(c.key, n), ...r.unstrike(c.key, n)]),
      ]);
      // a page of labels alone (fifth's steps, drawn on its screen, decision 171) sends nothing
      if (r.panel.controls.some((c) => c.type !== 'label')) expect(sent.length).toBeGreaterThan(0);
      expect(sent.filter((m) => !isLive(m))).toEqual([]);
    }
  });
});

describe('the Circuit Tracks beyond its front panel (decisions 021 and 043, Programmer’s Reference Guide pp. 3–12)', () => {
  const block = (id: string, channels: Record<string, number> = {}) => new PanelRuntime(CIRCUIT_TRACKS_CONTROL.more!(channels).find((m) => m.id === id)!.panel);
  const field = (id: string) => fieldById(id)!;

  it('keeps below the face what it doesn’t show: the drums and the project; a synth’s patch is the editor’s', () => {
    expect(CIRCUIT_TRACKS_CONTROL.more!({}).map((m) => m.id)).toEqual(['drums', 'project']);
  });

  it('sends a synth’s CC parameter as itself on the synth’s channel: filter frequency CC 74, polyphony CC 3 over 0–2', () => {
    expect(liveMessages(field('filter.Frequency'), 0, 1)).toEqual([hex('B0 4A 00')]);
    expect(liveMessages(field('voice.Polyphony'), 1, 1)).toEqual([hex('B0 03 01')]);
    expect(liveMessages(field('osc2.Wave'), 29, 2)).toEqual([hex('B1 1D 1D')]);
  });

  it('sends an NRPN as CC 99, 98, then its 7-bit value in Data Entry, as NC Editor does: env 2 attack 0:1, mod 12’s depth 2:12, M8’s D depth 3:127', () => {
    expect(liveMessages(field('env2.Attack'), 127, 1)).toEqual([hex('B0 63 00'), hex('B0 62 01'), hex('B0 06 7F')]);
    expect(liveMessages(field('mod12.depth'), 0, 1)).toEqual([hex('B0 63 02'), hex('B0 62 0C'), hex('B0 06 00')]);
    expect(liveMessages(field('macro8.d.depth'), 127, 1)).toEqual([hex('B0 63 03'), hex('B0 62 7F'), hex('B0 06 7F')]);
    expect(liveMessages(field('mod13.depth'), 0, 1)).toEqual([]);
  });

  it('flips an LFO’s flag between its two values: LFO 2 key sync 0:122, 24 off and 25 on', () => {
    const r = new PanelRuntime(parameterPanel('lfo', 'LFO', 1, SYNTH_SECTIONS));
    expect(r.move('sections/lfo2/Key_sync', { x: 1 })).toEqual([hex('B0 63 00'), hex('B0 62 7A'), hex('B0 06 19'), hex('B0 26 00')]);
  });

  it('sends the drums’ on their channel and the project’s on 16: drum 3 decay CC 47, reverb type 1:18, synth 1 pan CC 117', () => {
    expect(block('drums').move('sections/drum3/Decay', { x: 1 })).toEqual([hex('B9 2F 7F')]);
    expect(block('drums', { drums: 11 }).move('sections/drum3/Decay', { x: 1 })).toEqual([hex('BA 2F 7F')]);
    const p = block('project');
    expect(p.move('sections/reverb/Type', { x: 1 })).toEqual([hex('BF 63 01'), hex('BF 62 12'), hex('BF 06 05'), hex('BF 26 00')]);
    expect(p.move('sections/mix/Synth_1_pan', { x: 1 })).toEqual([hex('BF 75 7F')]);
  });

  it('names every value of a choice, one for each value its range has', () => {
    for (const s of [...SYNTH_SECTIONS, ...PROJECT_SECTIONS])
      for (const p of s.parameters) if (p.values) expect([s.label, p.name, p.values.length]).toEqual([s.label, p.name, p.hi - p.lo + 1]);
  });

  it('places every synth parameter in the patch’s bytes but the LFOs’ flags and fade mode, which share a byte of bits', () => {
    const unplaced = SYNTH_SECTIONS.flatMap((s) => s.parameters.filter((p) => PATCH_AT[s.id]?.[p.name] === undefined).map((p) => `${s.id}/${p.name}`));
    expect(unplaced).toEqual([
      'lfo1/One shot',
      'lfo1/Key sync',
      'lfo1/Common sync',
      'lfo1/Delay trigger',
      'lfo1/Fade mode',
      'lfo2/One shot',
      'lfo2/Key sync',
      'lfo2/Common sync',
      'lfo2/Delay trigger',
      'lfo2/Fade mode',
    ]);
  });

  it('stands a synth’s macros on the face where its patch has them, sending nothing: macro 1 at byte 204', () => {
    const body = new Uint8Array(340);
    body[204] = 127;
    body[204 + 17 * 2] = 64;
    const messages = patchMessages(body, 3);
    expect(messages.every((m) => m[0] === 0xb2)).toBe(true);
    const face = new PanelRuntime(CIRCUIT_TRACKS_CONTROL.panel({ synth2: 3 }));
    for (const m of messages) face.receive(m);
    expect(face.value('tracks/synth2/macro1').x).toBe(1);
    expect(Math.round(face.value('tracks/synth2/macro3').x * 127)).toBe(64);
  });
});

describe('what a message does, as its driver says (decisions 022 and 073)', () => {
  const caution = (c: RemoteControl, data: number[], channels: Record<string, number> = {}) => c.impacts?.(channels).find((k) => k.matches(data))?.id;
  const impact = (c: RemoteControl, data: number[], channels: Record<string, number> = {}) => messageImpact(data, c.impacts?.(channels) ?? []).impact;

  it('turns the EP-133’s knobs X and Y with CC 12 and 13, 1–127 (14.5), and asks before the first', () => {
    const r = new PanelRuntime(EP_133_CONTROL.panel({ ep133: 3 }));
    expect(r.move('top/x', { x: 1 })).toEqual([hex('B2 0C 7F')]);
    expect(r.move('top/y', { x: 0 })).toEqual([hex('B2 0D 01')]);
    expect(caution(EP_133_CONTROL, hex('B2 0C 7F'), { ep133: 3 })).toBe('ep-133-fx');
    expect(caution(EP_133_CONTROL, hex('B2 01 7F'), { ep133: 3 })).toBeUndefined();
    expect(caution(EP_133_CONTROL, hex('B0 0C 7F'), { ep133: 3 })).toBeUndefined();
    expect(impact(EP_133_CONTROL, hex('B2 0C 7F'), { ep133: 3 })).toBe('persistent');
    expect(impact(EP_133_CONTROL, hex('B2 01 7F'), { ep133: 3 })).toBe('parameter');
  });

  it('offers the Circuit Tracks’ patches on the synths’ channels and its projects on 16, 1–64 (p. 10), and asks before loading a project', () => {
    const params = CIRCUIT_TRACKS_DRIVER.parameters!;
    const channels = channelsFor(CIRCUIT_TRACKS_DRIVER, { synth2: 5 });
    expect(programsOf(params, channels).map((p) => [p.id, p.channel, p.values.length])).toEqual([
      ['synth1.patch', 1, 64],
      ['synth2.patch', 5, 64],
      ['project', 16, 64],
    ]);
    expect(programChange(5, 64)).toEqual(hex('C4 3F'));
    const classes = impactClassesOf(CIRCUIT_TRACKS_DRIVER, channels);
    const kind = (data: number[]) => classes.find((k) => k.matches(data))?.id;
    expect(kind(programChange(5, 1))).toBe('program:synth2.patch');
    expect(kind(programChange(16, 3))).toBe('program:project');
    expect(kind(hex('B0 50 7F'))).toBeUndefined();
    // a patch is values; a project is more, loaded over the one playing
    expect(messageImpact(programChange(5, 1), classes).impact).toBe('parameter');
    expect(messageImpact(programChange(16, 3), classes).impact).toBe('destructive');
  });

  it('does not ask before a Circuit Tracks patch edit: it is lost on a restart unless saved on the device', () => {
    expect(caution(CIRCUIT_TRACKS_CONTROL, hex('B0 4A 00'))).toBeUndefined();
    expect(impact(CIRCUIT_TRACKS_CONTROL, hex('B0 4A 00'))).toBe('parameter');
    expect(impact(CIRCUIT_TRACKS_CONTROL, hex('90 3C 64'))).toBe('toggle');
  });
});
