/**
 * A setup's cables as its page writes them (version 15, decision 209): a plug at each end, each by its address, `[[devices/ep-133#output]]`,
 * the jack by the id its driver gives it, and past the link the channels it takes there, `[[devices/ep-133#output]]/1`.
 * A side that lists several is a splitter's: one plug against several goes to each, as many against as many each to its
 * own. What is read of a cable is the routes it makes, one from a jack to a jack, as versions 4 to 14 wrote them; which
 * routes are one cable follows from their sockets, since a socket takes one plug. Pure.
 */
import { anchorNamed, anchorsOf, type Direction, type Jack } from '../devices/jacks';
import { COMPUTER, isHost, type Route, type Signal } from './library';
import type { YamlValue } from './yaml';

/** A device page's jacks as its driver declares them, by its name; none where they aren't known. */
export type JacksOf = (page: string) => readonly Jack[] | undefined;

/** One end of a cable: the page it is at (or this computer), its jack, and the channels it takes there, all where none are said. */
export interface Plug {
  readonly page: string;
  readonly jack?: string;
  readonly channels?: readonly number[];
}

// what a link can't hold in words of a person's own, written as an address is on the web
const escaped = (s: string) => s.replace(/[%[\]|#]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const read = (s: string) => s.replace(/%(25|5B|5D|7C|23)/gi, (_, x: string) => String.fromCharCode(parseInt(x, 16)));

/** A plug as its address. */
export function plugText(p: Plug): string {
  const at = `${isHost(p.page) ? COMPUTER : p.page}${p.jack ? `#${escaped(p.jack)}` : ''}`;
  return `${isHost(p.page) ? at : `[[${at}]]`}${p.channels?.length ? `/${p.channels.join('+')}` : ''}`;
}

/** The plug an address names; none where it is no address of one. */
export function plugOf(text: string): Plug | undefined {
  const m = /^(?:\[\[([^[\]|#@]+)(?:#([^[\]|#]+))?\]\]|computer(?:#([^[\]|#]+?))?)(?:\/([1-9]\d*(?:\+[1-9]\d*)*))?$/.exec(text.trim());
  if (!m) return undefined;
  const jack = m[2] ?? m[3];
  return { page: m[1]?.trim() ?? COMPUTER, ...(jack ? { jack: read(jack).trim() } : {}), ...(m[4] ? { channels: m[4].split('+').map(Number) } : {}) };
}

/** A route's plug at one end. */
const plugAt = (r: Route, side: Direction): Plug => {
  const jack = side === 'out' ? r.out : r.in;
  const channels = r.channels?.[side];
  return { page: side === 'out' ? r.from : r.to, ...(jack ? { jack } : {}), ...(channels ? { channels } : {}) };
};

/** A route with its jacks by the ids their driver gives them; words no jack is known by stay the person's. */
export function namedRoute(r: Route, jacksOf: JacksOf): Route {
  const id = (side: Direction) => {
    const words = side === 'out' ? r.out : r.in;
    const jacks = words ? jacksOf(side === 'out' ? r.from : r.to) : undefined;
    // (in whichever of its modes the jack carries it)
    const a = jacks && anchorNamed(everyAnchor(jacks), r.signal, side, words!);
    return a ? (a.stream.id ? `${a.jack.id}/${a.stream.id}` : a.jack.id) : words;
  };
  const out = id('out');
  const into = id('in');
  return { ...r, ...(out ? { out } : {}), ...(into ? { in: into } : {}) };
}

/** A jack's label for the words a route names it by, else those words. */
export function jackSaid(jacks: readonly Jack[] | undefined, signal: Signal, side: Direction, words: string | undefined): string | undefined {
  const a = words && jacks ? anchorNamed(everyAnchor(jacks), signal, side, words) : undefined;
  return a ? (a.stream.id ? a.label : a.jack.label) : words;
}

const everyAnchor = (jacks: readonly Jack[]) => jacks.flatMap((j) => j.modes.flatMap((m) => anchorsOf([j], { [j.id]: m.id })));

/** A cable: the routes it makes, one plug to one plug each, and how many plugs it has in all. */
export interface Cable {
  readonly routes: readonly Route[];
  readonly plugs: number;
}

/**
 * The sockets a route's end stands in: its jack, or each side of a pair of sockets its channels are (`×2`); none where no
 * jack is said, which is no socket known.
 */
function socketsOf(p: Plug, side: Direction, jacksOf: JacksOf): string[] {
  if (!p.jack) return [];
  const jack = jacksOf(p.page)?.find((j) => j.id === p.jack);
  const at = `${side} ${p.page}#${p.jack}`;
  return jack && /×\s?2$/.test(jack.connector) ? (p.channels ?? [1, 2]).map((c) => `${at}/${c}`) : [at];
}

/**
 * Routes as the cables that make them, in their order: two from one socket, or into one, are one cable, a splitter,
 * where they carry the same signal under the same note.
 */
export function cablesOf(routes: readonly Route[], jacksOf: JacksOf = () => undefined): Cable[] {
  const groups: { signal: Signal; note: string | undefined; routes: { at: number; route: Route }[]; sockets: Set<string>; loose: number }[] = [];
  routes.forEach((route, at) => {
    const named = namedRoute(route, jacksOf);
    const [a, b] = [socketsOf(plugAt(named, 'out'), 'out', jacksOf), socketsOf(plugAt(named, 'in'), 'in', jacksOf)];
    const mine = [...a, ...b];
    const one = { signal: route.signal, note: route.note, routes: [{ at, route }], sockets: new Set(mine), loose: (a.length ? 0 : 1) + (b.length ? 0 : 1) };
    // (a route may join two cables into one: it is plugged into both)
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i]!;
      if (g.signal !== one.signal || g.note !== one.note || !mine.some((s) => g.sockets.has(s))) continue;
      one.routes.push(...g.routes);
      for (const s of g.sockets) one.sockets.add(s);
      one.loose += g.loose;
      groups.splice(i, 1);
    }
    one.routes.sort((x, y) => x.at - y.at);
    groups.push(one);
  });
  return groups.sort((x, y) => x.routes[0]!.at - y.routes[0]!.at).map((g) => ({ routes: g.routes.map((r) => r.route), plugs: g.sockets.size + g.loose }));
}

/** Routes as a page of version 15 writes them: its `cables`. */
export function cablesYaml(routes: readonly Route[], jacksOf: JacksOf = () => undefined): YamlValue[] {
  return cablesOf(
    routes.map((r) => namedRoute(r, jacksOf)),
    jacksOf,
  ).map(({ routes: rs }): YamlValue => {
    const side = (s: Direction) => {
      const plugs = rs.map((r) => plugText(plugAt(r, s)));
      return new Set(plugs).size === 1 ? plugs[0]! : plugs;
    };
    const { signal, note } = rs[0]!;
    return { from: side('out'), to: side('in'), signal, ...(note ? { note } : {}) };
  });
}

/** The routes a cable's sides make: one plug against several to each, as many against as many each to its own; none where they don't meet. */
export function routesOf(from: readonly Plug[], to: readonly Plug[], signal: Signal, note?: string): Route[] | undefined {
  const n = Math.max(from.length, to.length);
  if (!from.length || !to.length || (from.length !== n && from.length !== 1) || (to.length !== n && to.length !== 1)) return undefined;
  return Array.from({ length: n }, (_, i) => {
    const a = from[from.length === 1 ? 0 : i]!;
    const b = to[to.length === 1 ? 0 : i]!;
    const channels = { ...(a.channels ? { out: a.channels } : {}), ...(b.channels ? { in: b.channels } : {}) };
    return {
      from: a.page,
      to: b.page,
      signal,
      ...(a.jack ? { out: a.jack } : {}),
      ...(b.jack ? { in: b.jack } : {}),
      ...(a.channels || b.channels ? { channels } : {}),
      ...(note ? { note } : {}),
    };
  });
}
