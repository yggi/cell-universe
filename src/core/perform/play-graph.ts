/**
 * A play as a graph (decision 207, step 4): what the stage takes of a play (its score, its parts, their chains, its mix and
 * its main chain) said in the one structure a device's inside is said in, so the net and the grid draw it as they draw
 * that. Its shape follows from the play's places (decision 193): the score into Arrange, a router of a row a part; each
 * part through its processors, its instruments and its effects; the mixer, a row a part, what comes back from its sends
 * among them; the main chain, out. What a place is besides its wires (its page, its part, what readiness says) stands
 * beside the graph, by its address. Pure.
 */
import { notes, type Graph, type GraphNode as Feature, type Row, type Signal, type Wire } from '../graph';
import { busesIn, featuresIn, partsIn, treeOf, voicesIn } from './groups';
import type { NetCell } from './device-net';
import type { GraphFeature, GraphGroup, GraphPart, Ready, StageGraphIn } from './stage-graph';

/** What a place of a play is, beside what the graph says of it. */
export interface PlayPlace extends Ready {
  /** The part, or the group of parts, it is of. */
  readonly part?: string;
  readonly colour?: string;
  /** The page it stands for: its link. */
  readonly page?: string;
  /** What it is, where its role isn't the word for it. */
  readonly word?: string;
  /** A device played, not an instrument here. */
  readonly device?: true;
  /** The page the stage stands on. */
  readonly subject?: true;
}

export interface PlayGraph {
  readonly graph: Graph;
  /** By a node's id, or `node/row`. */
  readonly places: Readonly<Record<string, PlayPlace>>;
  /** Each node's column, by what it is, for the net (`NetOptions.ranks`): sources, Arrange, the play's processors, a part's, instruments, effects, groups, the mixer, what is past it. */
  readonly ranks: Readonly<Record<string, number>>;
  /** What each cell shows, by the parameter it names. */
  readonly values: Readonly<Record<string, NetCell>>;
  /** Where it is heard: what the one jack it has leads to. */
  readonly output?: { readonly title: string; readonly page?: string };
}

/** An id as a wire can name it: a page's path and a part's name hold what a wire's text is parted by. */
export const placeId = (id: string): string => id.replace(/[/,>#%]|^\s|\s$/g, (c) => encodeURIComponent(c));

const NOTES = [notes];
/** Sound with nothing said of its channels: a part may be called `1`, and is not the first of two. */
const SOUND: readonly Signal[] = [{ kind: 'audio', id: 'audio' }];
const ready = (r: Ready): Ready => (r.verdict ? { verdict: r.verdict, ...(r.says ? { says: r.says } : {}) } : {});
const some = <T>(key: string, x: T | undefined) => (x === undefined || x === '' || x === false ? {} : { [key]: x });
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function playGraphOf(g: StageGraphIn): PlayGraph {
  const tree = treeOf(g);
  const chains = partsIn(tree.group).map(({ part, steps }) => ({ p: part!, events: featuresIn(steps, 'events'), voices: voicesIn(steps), audio: featuresIn(steps, 'audio') }));
  const buses = tree.group.join ? busesIn(tree.group) : [];
  const nodes: Feature[] = [];
  const wires: Wire[] = [];
  const places: Record<string, PlayPlace> = {};
  const values: Record<string, NetCell> = {};
  const wire = (from: readonly string[], to: readonly string[]) => {
    if (from.length && to.length) wires.push(`${from.join(', ')} > ${to.join(', ')}`);
  };
  const ranks: Record<string, number> = {};
  const longest = (xs: readonly number[]) => Math.max(0, ...xs);
  const EVERY = 2;
  const EVENTS = EVERY + tree.each.length;
  const VOICES = EVENTS + longest(chains.map((c) => c.events.length));
  const EFFECTS = VOICES + 1;
  const GROUPS = EFFECTS + longest(chains.map((c) => c.audio.length));
  const GROUP = 1 + longest(buses.map((b) => b.bus.audio.length));
  const deep = (id: string): number =>
    longest(
      buses
        .find((b) => b.id === id)!
        .bus.parts.filter((x) => buses.some((b) => b.id === x))
        .map((x) => 1 + deep(x)),
    );
  const MIX = GROUPS + GROUP * longest(buses.map((b) => 1 + deep(b.id)));
  const say = (at: string, p: PlayPlace) => (places[at] = p);
  const ofPart = (p: { readonly id: string; readonly colour: string }) => ({ part: p.id, colour: p.colour });
  /** A node of one line: a processor, an effect, a source; its row by the name of what goes through it, so a part is one line from end to end. */
  const one = (id: string, line: string, title: string, role: Feature['role'], rank: number, row: Omit<Row, 'id' | 'label'>, place: PlayPlace): string => {
    nodes.push({ id, title, ...(role ? { role } : {}), rows: [{ id: line, label: title, ...row }] });
    say(id, place);
    ranks[id] = rank;
    return `${id}/${line}`;
  };
  /** Processors in turn, each on from the one before; what the last gives. */
  const inTurn = (
    id: string,
    line: string,
    role: 'processor' | 'effect',
    rank: number,
    features: readonly { readonly feature: GraphFeature }[],
    from: readonly string[],
    place: PlayPlace,
  ): readonly string[] =>
    features.reduce<readonly string[]>((last, { feature: s }, k) => {
      const signal = role === 'effect' ? SOUND : NOTES;
      const at = one(
        `${id}-${k}`,
        line,
        s.title,
        role,
        rank + k,
        { in: signal, out: signal, ...some('says', s.sub) },
        { ...place, page: s.name, ...(s.subject ? { subject: true } : {}), ...ready(s) },
      );
      wire(last, [at]);
      return [at];
    }, from);

  // the score, a row a part where Arrange splits it, and the play's own processors, each part's notes on a row of its own
  const last = new Map<string, readonly string[]>();
  const scored = g.parts.filter((p) => p.from.kind === 'score');
  const rowOf = (p: GraphPart) => placeId(p.id);
  if (scored.length) {
    const split = scored.length > 1;
    const title = g.score?.title ?? 'The score';
    const place = { word: 'score', ...some('page', g.score?.page), ...(g.score?.subject ? { subject: true as const } : {}) };
    const from = one(
      'score',
      split ? 'score' : rowOf(scored[0]!),
      title,
      'sequencer',
      0,
      { out: NOTES, ...some('says', g.score?.sub) },
      { ...place, ...(split ? {} : ofPart(scored[0]!)) },
    );
    if (split) {
      nodes.push({
        id: 'arrange',
        title: 'Arrange',
        role: 'router',
        rows: [
          { id: 'score', label: 'The score', in: NOTES },
          ...scored.map((p) => ({ id: rowOf(p), label: p.label, ...(p.voices.length ? { out: NOTES } : {}), ...some('says', p.from.kind === 'score' ? p.from.note : '') })),
        ],
      });
      ranks['arrange'] = 1;
      wire([from], ['arrange/score']);
    }
    for (const p of scored) {
      if (split) say(`arrange/${rowOf(p)}`, ofPart(p));
      last.set(p.id, [split ? `arrange/${rowOf(p)}` : from]);
    }
    featuresIn(tree.each, 'events').forEach(({ feature: s }, k) => {
      const id = `every-${k}`;
      say(id, { page: s.name, ...(split ? {} : ofPart(scored[0]!)), ...(s.subject ? { subject: true } : {}), ...ready(s) });
      ranks[id] = EVERY + k;
      const knobs = scored.some((p) => s.knobs?.[p.id]);
      nodes.push({
        id,
        title: s.title,
        role: 'processor',
        ...(knobs ? { columns: [{ id: 'by', label: s.title, is: 'amount' }] } : {}),
        rows: scored.map((p) => {
          const knob = s.knobs?.[p.id];
          const parameter = `${id}.${p.id}`;
          if (knob) values[parameter] = { is: 'words', words: knob.words };
          return {
            id: rowOf(p),
            label: split ? p.label : s.title,
            ...(p.voices.length ? { in: NOTES, out: NOTES } : {}),
            ...(knob ? { cells: { by: parameter } } : some('says', s.sub)),
          };
        }),
      });
      for (const p of scored) {
        say(`${id}/${rowOf(p)}`, ofPart(p));
        if (p.voices.length) wire(last.get(p.id)!, [`${id}/${rowOf(p)}`]);
        last.set(p.id, [`${id}/${rowOf(p)}`]);
      }
    });
  }
  for (const p of g.parts) {
    if (p.from.kind === 'score') continue;
    const { title, sub, page, kind } = p.from;
    const place = { ...ofPart(p), word: kind === 'audio' ? 'sound' : 'played live', ...some('page', page), ...ready(p.from) };
    last.set(p.id, [
      one(`from-${rowOf(p)}`, rowOf(p), title, kind === 'live' ? 'controller' : undefined, 0, { out: kind === 'audio' ? SOUND : NOTES, ...some('says', sub) }, place),
    ]);
  }

  // the controllers played in beside them: a row a part, since each part's keys go their own way (decision 202)
  const inputs = new Map<string, { readonly node: Feature & { rows: Row[] } }>();
  const inputsOf = (p: GraphPart, playing: boolean): string[] =>
    (playing ? (p.inputs ?? []) : []).map((x) => {
      const id = `input-${placeId(x.id)}`;
      const had = inputs.get(x.id);
      const node = had?.node ?? { id, title: x.title, role: 'controller' as const, rows: [] };
      node.rows.push({ id: rowOf(p), label: p.label, out: NOTES });
      if (!had) {
        inputs.set(x.id, { node });
        nodes.push(node);
        say(id, { word: 'played live', ...some('page', x.page), ...ready(x) });
      }
      say(`${id}/${rowOf(p)}`, ofPart(p));
      return `${id}/${rowOf(p)}`;
    });

  // each part through its processors, onto its instruments, and through its effects where it is heard here
  const devices = new Map<string, Feature & { rows: Row[] }>();
  const heard = new Map<string, readonly string[]>();
  for (const { p, events, voices, audio: effects } of chains) {
    const id = rowOf(p);
    let sound: string[] = [];
    if (voices.length) {
      const own = [...last.get(p.id)!, ...inputsOf(p, true)];
      const played = events.length ? inTurn(`events-${id}`, id, 'processor', EVENTS, events, own, ofPart(p)) : own;
      const into: string[] = [];
      const here = voices.filter((v) => !v.device);
      if (here.length) {
        const node = `voice-${id}`;
        ranks[node] = VOICES;
        const out = here.some((v) => v.heard) ? { out: SOUND } : {};
        const placeOf = (v: (typeof here)[number]): PlayPlace => ({ ...ofPart(p), ...some('page', v.page), ...(v.subject ? { subject: true } : {}), ...ready(v) });
        if (here.length === 1) one(node, id, here[0]!.title, 'instrument', VOICES, { in: NOTES, ...out, ...some('says', here[0]!.sub) }, placeOf(here[0]!));
        else {
          // (its layers are one instrument: its notes to each, their sound out as one)
          nodes.push({
            id: node,
            title: `${here.length} instruments`,
            role: 'instrument',
            rows: [
              { id, label: p.label, in: NOTES, ...out, says: p.split ? 'split' : 'layered' },
              ...here.map((v, i) => ({ id: `layer-${i}`, label: v.title, of: id, ...some('says', v.sub) })),
            ],
          });
          say(node, ofPart(p));
          here.forEach((v, i) => say(`${node}/layer-${i}`, placeOf(v)));
        }
        into.push(`${node}/${id}`);
        if (here.some((v) => v.heard)) sound.push(`${node}/${id}`);
      }
      for (const v of voices) {
        if (!v.device) continue;
        const node = `device-${placeId(v.device)}`;
        let at = devices.get(v.device);
        if (!at) {
          at = { id: node, title: v.deviceTitle ?? v.device, role: 'instrument', rows: [] };
          devices.set(v.device, at);
          ranks[node] = VOICES;
          nodes.push(at);
          say(node, { page: v.device, word: 'device', device: true });
        }
        const row = `${id}${at.rows.some((r) => r.id === id) ? `~${at.rows.length}` : ''}`;
        at.rows.push({ id: row, label: v.title, in: NOTES, ...some('says', v.back) });
        say(`${node}/${row}`, { ...ofPart(p), ...ready(v) });
        if (v.verdict && places[node]!.verdict !== 'warn') say(node, { ...places[node]!, ...ready(v) });
        into.push(`${node}/${row}`);
      }
      wire(played, into);
    } else if (p.from.kind === 'audio') sound = [...last.get(p.id)!];
    heard.set(p.id, sound.length ? inTurn(`audio-${id}`, id, 'effect', EFFECTS, effects, sound, ofPart(p)) : []);
  }

  // the mixers, a group's and then the play's: a row a part, or a group in it
  type Strip = { readonly part: GraphPart } | { readonly bus: GraphGroup };
  const strips = (ids: readonly string[]): Strip[] =>
    ids.flatMap((id): Strip[] => {
      const bus = buses.find((b) => b.id === id)?.bus;
      if (bus) return [{ bus }];
      const part = g.parts.find((p) => p.id === id);
      return part && (part.strip || part.voices.some((v) => v.heard) || part.from.kind === 'audio') ? [{ part }] : [];
    });
  const sends = tree.group.join ? (g.sends ?? []) : [];
  /** A mixer of these, its ways out besides; each strip wired from what its part or group is heard out of. */
  const mixer = (id: string, title: string, from: readonly Strip[], place: PlayPlace, whole: string, rank: number, more: readonly Row[] = [], sending: typeof sends = []) => {
    nodes.push({
      id,
      title,
      role: 'mixer',
      columns: [{ id: 'level', label: 'Level', is: 'level' }, ...sending.map((s, k) => ({ id: `send-${k}`, label: s.title, is: 'amount' as const }))],
      rows: [
        ...from.map((s): Row => {
          const x = 'part' in s ? s.part : s.bus;
          const row = placeId(x.id);
          say(`${id}/${row}`, ofPart(x));
          if (!heard.get(x.id)?.length) return { id: row, label: x.label, says: 'on its device' };
          const cells: Record<string, string> = { level: `${x.id}.level` };
          values[`${x.id}.level`] = x.strip?.mute
            ? { is: 'words', words: 'muted' }
            : x.strip && x.strip.level === undefined
              ? { is: 'unread' }
              : { is: 'bar', share: x.strip?.level ?? 1 };
          sending.forEach((e, k) => {
            const to = e.rows?.find((r) => r.part === x.id);
            const amount = to?.level ?? to?.note;
            if (amount === undefined) return;
            cells[`send-${k}`] = `${x.id}.send-${k}`;
            values[`${x.id}.send-${k}`] = typeof amount === 'number' ? { is: 'bar', share: amount } : { is: 'words', words: amount };
          });
          return { id: row, label: x.label, in: SOUND, cells, ...(x.strip?.solo ? { says: 'solo' } : {}) };
        }),
        ...more,
        { id: whole, label: 'The mix', out: SOUND },
      ],
    });
    say(id, place);
    ranks[id] = rank;
    for (const s of from) {
      const x = 'part' in s ? s.part : s.bus;
      wire(heard.get(x.id) ?? [], [`${id}/${placeId(x.id)}`]);
    }
  };
  for (const { bus, steps } of buses) {
    const line = placeId(bus.id);
    const id = `bus-${line}`;
    mixer(id, bus.label, strips(bus.parts), { ...ofPart(bus), word: 'group' }, line, GROUPS + GROUP * deep(bus.id));
    say(`${id}/${line}`, ofPart(bus));
    heard.set(bus.id, inTurn(`group-${line}`, line, 'effect', GROUPS + GROUP * deep(bus.id) + 1, featuresIn(steps, 'audio'), [`${id}/${line}`], ofPart(bus)));
  }
  const mixed = tree.group.join ? strips(tree.group.parts.map((p) => p.id)) : [];
  if (!mixed.length) return { graph: { ports: [], nodes, wires }, places, ranks, values };
  const ways = sends.flatMap((s, k): Row[] => [
    { id: `send-${k}`, label: `To ${s.title}`, out: SOUND },
    ...(s.back ? [{ id: `send-${k}-return`, label: `From ${s.title}`, in: SOUND, of: 'mix' }] : []),
  ]);
  mixer('mix', 'Mixer', mixed, {}, 'mix', MIX, ways, sends);
  sends.forEach((s, k) => {
    const out = inTurn(`send-${k}`, `send-${k}`, 'effect', MIX + 1, [{ feature: s }], [`mix/send-${k}`], {});
    if (s.back) wire(out, [`mix/send-${k}-return`]);
  });
  wire(inTurn('main', 'mix', 'effect', MIX + 1, featuresIn(tree.after, 'audio'), ['mix/mix'], {}), ['#out']);
  return {
    graph: { ports: [{ id: 'out', label: 'Output', out: SOUND }], nodes, wires },
    places,
    ranks,
    values,
    output: { title: capital(g.output ?? 'the app’s output'), ...some('page', g.outputPage) },
  };
}
