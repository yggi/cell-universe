/**
 * A check's capture as a page of its owner (decision 110): a setup's routing map at `<setup>/routing`, a device's
 * profile at `<device>/profile`, each a `data` page of its own `format` whose frontmatter holds what was found, every
 * device named by a link so a rename carries it, every tap of an input a link and its track. Silence (−∞ dBFS) is
 * written `null`, which the library's YAML holds where it refuses `.inf`. What a capture changes against the page kept
 * is said key by key, before and after, as the sample editor says a recipe's (decision 082). Pure.
 */
import { linkedPage, linkTo } from '../format/library';
import type { Frontmatter } from '../format/page';
import type { YamlValue } from '../format/yaml';
import type { DeviceProfile, Sound } from './device';
import type { ProbeTap, RoutingMap, SendMap, StripMap } from './probe';

export const ROUTING_MAP_FORMAT = 'routing-map@1';
export const DEVICE_PROFILE_FORMAT = 'device-profile@1';

/** Where a setup's routing map is kept: beside its page, under its name. */
export const routingPageName = (setup: string): string => `${setup}/routing`;
/** Where a device's profile is kept: beside its page, under its name. */
export const profilePageName = (device: string): string => `${device}/profile`;

/** A capture read back: what it holds, the taps it names, when, and the inputs it was heard through. */
export interface KeptRoutingMap {
  readonly setup: string;
  readonly map: RoutingMap;
  readonly taps: readonly ProbeTap[];
  readonly captured: string;
  readonly heardBy: readonly string[];
}
export interface KeptDeviceProfile {
  readonly device: string;
  readonly profile: DeviceProfile;
  readonly taps: readonly ProbeTap[];
  readonly captured: string;
  readonly heardBy: readonly string[];
}

// ── writing

const num = (v: number): number | null => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const nums = (vs: readonly number[]): (number | null)[] => vs.map(num);
/** A tap's id (`<page>#<track>`) as its input's link and its track. */
function tapRef(id: string): { [k: string]: YamlValue } {
  const at = id.indexOf('#');
  return at < 0 ? { device: linkTo(id) } : { device: linkTo(id.slice(0, at)), track: id.slice(at + 1) };
}
const tapOf = (t: ProbeTap): { [k: string]: YamlValue } => ({
  device: linkTo(t.device),
  track: t.label,
  ...(t.jack ? { jack: t.jack } : {}),
  ...(t.strip !== undefined ? { strip: t.strip } : {}),
});
const heardBy = (taps: readonly ProbeTap[]) => [...new Set(taps.map((t) => t.device))].map(linkTo);
const soundOf = (s: Sound): { [k: string]: YamlValue } => ({ peak: num(s.peak), bands: nums(s.bands) });

/** A setup's routing map as its page's frontmatter. */
export function routingMapFrontmatter(o: {
  readonly setup: string;
  readonly title: string;
  readonly map: RoutingMap;
  readonly taps: readonly ProbeTap[];
  readonly captured: string;
}): Frontmatter {
  const { map } = o;
  return {
    kind: 'data',
    title: `${o.title} · routing`,
    format: ROUTING_MAP_FORMAT,
    setup: linkTo(o.setup),
    captured: o.captured,
    'heard-by': heardBy(o.taps),
    taps: o.taps.map(tapOf),
    heard: Object.entries(map.heard).map(([source, on]) => ({ source: linkTo(source), on: on.map(tapRef) })),
    strips: map.strips.map((s) => ({
      strip: s.strip,
      tap: tapRef(s.tap),
      sources: s.sources.map(linkTo),
      ...(s.via ? { via: linkTo(s.via) } : {}),
      ...(s.shared ? { shared: true } : {}),
    })),
    sends: map.sends.map((s) => ({ send: s.send, from: s.from, returns: s.returns.map(tapRef), self: s.self, ...(s.point ? { point: s.point } : {}) })),
    silent: map.silent.map(linkTo),
  };
}

/** A device's profile as its page's frontmatter. */
export function deviceProfileFrontmatter(o: {
  readonly title: string;
  readonly profile: DeviceProfile;
  readonly taps: readonly ProbeTap[];
  readonly captured: string;
}): Frontmatter {
  const p = o.profile;
  return {
    kind: 'data',
    title: `${o.title} · profile`,
    format: DEVICE_PROFILE_FORMAT,
    device: linkTo(p.device),
    captured: o.captured,
    'heard-by': heardBy(o.taps),
    taps: o.taps.map(tapOf),
    as: p.as,
    roles: [...p.roles],
    ...(p.identity ? { identity: p.identity.map((i) => ({ label: i.label, value: i.value })) } : {}),
    // not `channels`, which the library reads as a recording's count wherever it is
    'midi-channels': [...p.channels],
    heardOn: p.heardOn.map(tapRef),
    ...(p.sound ? { sound: soundOf(p.sound) } : {}),
    ...(p.through
      ? {
          through: {
            ...(p.through.gainDb !== undefined ? { gainDb: num(p.through.gainDb) } : {}),
            ...(p.through.latencyMs !== undefined ? { latencyMs: num(p.through.latencyMs) } : {}),
          },
        }
      : {}),
    ...(p.latencyMs !== undefined ? { latencyMs: num(p.latencyMs) } : {}),
    ...(p.programs ? { programs: { tried: p.programs.tried, changed: [...p.programs.changed], silent: [...p.programs.silent] } } : {}),
    ...(p.ccs ? { ccs: { tried: [...p.ccs.tried], effective: p.ccs.effective.map((c) => ({ cc: c.cc, peak: num(c.peak), bands: num(c.bands) })) } } : {}),
    ...(p.answers ? { answers: p.answers } : {}),
  };
}

// ── reading: loose, a key that isn't as written taken as absent; a page of another format read as none

type Meta = Readonly<Record<string, unknown>>;
const isMap = (v: unknown): v is Meta => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const page = (v: unknown): string | undefined => (typeof v === 'string' ? linkedPage(v) : undefined);
const pages = (v: unknown): string[] => list(v).flatMap((x) => (page(x) ? [page(x)!] : []));
const n = (v: unknown): number | undefined => (typeof v === 'number' ? v : v === null ? -Infinity : undefined);
const ints = (v: unknown): number[] => list(v).filter((x): x is number => typeof x === 'number');
const dbs = (v: unknown): number[] => list(v).map((x) => n(x) ?? -Infinity);
/** A tap reference read back as its id. */
function refOf(v: unknown): string | undefined {
  if (!isMap(v)) return undefined;
  const d = page(v.device);
  if (!d) return undefined;
  return typeof v.track === 'string' ? `${d}#${v.track}` : d;
}
const refs = (v: unknown): string[] => list(v).flatMap((x) => (refOf(x) ? [refOf(x)!] : []));
function tapsOf(v: unknown): ProbeTap[] {
  return list(v).flatMap((x): ProbeTap[] => {
    if (!isMap(x)) return [];
    const d = page(x.device);
    const track = str(x.track);
    if (!d || !track) return [];
    return [{ id: `${d}#${track}`, device: d, label: track, ...(str(x.jack) ? { jack: str(x.jack)! } : {}), ...(typeof x.strip === 'number' ? { strip: x.strip } : {}) }];
  });
}

/** A routing map's page read back; none where it isn't one. */
export function readRoutingMap(meta: Meta): KeptRoutingMap | undefined {
  if (meta.format !== ROUTING_MAP_FORMAT) return undefined;
  const setup = page(meta.setup);
  if (!setup) return undefined;
  const heard: Record<string, string[]> = {};
  for (const h of list(meta.heard)) if (isMap(h) && page(h.source)) heard[page(h.source)!] = refs(h.on);
  const strips = list(meta.strips).flatMap((s): StripMap[] => {
    if (!isMap(s) || typeof s.strip !== 'number' || !refOf(s.tap)) return [];
    return [{ strip: s.strip, tap: refOf(s.tap)!, sources: pages(s.sources), ...(page(s.via) ? { via: page(s.via)! } : {}), ...(s.shared === true ? { shared: true } : {}) }];
  });
  const sends = list(meta.sends).flatMap((s): SendMap[] => {
    if (!isMap(s) || typeof s.send !== 'string' || typeof s.from !== 'number') return [];
    return [{ send: s.send, from: s.from, returns: refs(s.returns), self: s.self === true, ...(s.point === 'pre' || s.point === 'post' ? { point: s.point } : {}) }];
  });
  return {
    setup,
    map: { heard, strips, sends, silent: pages(meta.silent) },
    taps: tapsOf(meta.taps),
    captured: str(meta.captured) ?? '',
    heardBy: pages(meta['heard-by']),
  };
}

/** A device profile's page read back; none where it isn't one. */
export function readDeviceProfile(meta: Meta): KeptDeviceProfile | undefined {
  if (meta.format !== DEVICE_PROFILE_FORMAT) return undefined;
  const device = page(meta.device);
  const as = str(meta.as);
  if (!device || !as) return undefined;
  const sound = isMap(meta.sound) ? { peak: n(meta.sound.peak) ?? -Infinity, bands: dbs(meta.sound.bands) } : undefined;
  const th = isMap(meta.through) ? meta.through : undefined;
  const pr = isMap(meta.programs) ? meta.programs : undefined;
  const cc = isMap(meta.ccs) ? meta.ccs : undefined;
  const identity = list(meta.identity).flatMap((i) => (isMap(i) && str(i.label) && str(i.value) ? [{ label: str(i.label)!, value: str(i.value)! }] : []));
  const profile: DeviceProfile = {
    device,
    as: as as DeviceProfile['as'],
    roles: list(meta.roles).filter((r): r is DeviceProfile['as'] => typeof r === 'string'),
    ...(identity.length ? { identity } : {}),
    channels: ints(meta['midi-channels']),
    heardOn: refs(meta.heardOn),
    ...(sound ? { sound } : {}),
    ...(th ? { through: { ...(n(th.gainDb) !== undefined ? { gainDb: n(th.gainDb)! } : {}), ...(typeof th.latencyMs === 'number' ? { latencyMs: th.latencyMs } : {}) } } : {}),
    ...(typeof meta.latencyMs === 'number' ? { latencyMs: meta.latencyMs } : {}),
    ...(pr ? { programs: { tried: typeof pr.tried === 'number' ? pr.tried : 0, changed: ints(pr.changed), silent: ints(pr.silent) } } : {}),
    ...(cc
      ? {
          ccs: {
            tried: ints(cc.tried),
            effective: list(cc.effective).flatMap((e) => (isMap(e) && typeof e.cc === 'number' ? [{ cc: e.cc, peak: n(e.peak) ?? 0, bands: n(e.bands) ?? 0 }] : [])),
          },
        }
      : {}),
    ...(str(meta.answers) ? { answers: str(meta.answers)! } : {}),
  };
  return { device, profile, taps: tapsOf(meta.taps), captured: str(meta.captured) ?? '', heardBy: pages(meta['heard-by']) };
}

// ── what a capture changes

/** One thing a capture changes: its key, what it is in words, before and after. */
export interface Difference {
  readonly key: string;
  readonly label: string;
  readonly from: string;
  readonly to: string;
}
const NONE = '—';
const said = (xs: readonly string[]) => (xs.length ? xs.join(', ') : 'nothing');
function differences(rows: readonly (readonly [key: string, label: string, from: string | undefined, to: string | undefined])[]): Difference[] {
  return rows.flatMap(([key, label, from, to]) => ((from ?? NONE) === (to ?? NONE) ? [] : [{ key, label, from: from ?? NONE, to: to ?? NONE }]));
}

/** What capturing `now` changes against the map kept (none: everything is new), in words a tap and a page are said by. */
export function routingDifferences(
  was: RoutingMap | undefined,
  now: RoutingMap,
  o: { readonly tap: (id: string) => string; readonly title: (page: string) => string },
): Difference[] {
  const sources = [...new Set([...Object.keys(was?.heard ?? {}), ...Object.keys(now.heard)])];
  const heardOn = (m: RoutingMap | undefined, s: string) => (m && s in m.heard ? said(m.heard[s]!.map(o.tap)) : undefined);
  const stripSaid = (s: StripMap | undefined) => s && `${said(s.sources.map(o.title))}${s.via ? `, through ${o.title(s.via)}` : ''}${s.shared ? ', shared' : ''}`;
  const strips = [...new Set([...(was?.strips ?? []), ...now.strips].map((s) => s.strip))].sort((a, b) => a - b);
  const sendKey = (s: SendMap) => `${s.send}@${s.from}`;
  const sendSaid = (s: SendMap | undefined) =>
    s && `${s.returns.length ? `back on ${said(s.returns.map(o.tap))}` : 'back on nothing'}${s.self ? ', a loop' : ''}${s.point ? `, ${s.point}-fader` : ''}`;
  const sends = [...new Set([...(was?.sends ?? []), ...now.sends].map(sendKey))];
  const strip = (m: RoutingMap | undefined, n: number) => m?.strips.find((s) => s.strip === n);
  const send = (m: RoutingMap | undefined, k: string) => m?.sends.find((s) => sendKey(s) === k);
  return differences([
    ...sources.map((s) => [`heard:${s}`, `${o.title(s)} heard on`, heardOn(was, s), heardOn(now, s)] as const),
    ...strips.map((n) => [`strip:${n}`, `Strip ${n}`, stripSaid(strip(was, n)), stripSaid(strip(now, n))] as const),
    ...sends.map((k) => {
      const s = send(now, k) ?? send(was, k)!;
      return [`send:${k}`, `${s.send.toUpperCase().replace(/-/g, ' ')} from strip ${s.from}`, sendSaid(send(was, k)), sendSaid(send(now, k))] as const;
    }),
    ['silent', 'Heard nowhere', was ? said(was.silent.map(o.title)) : undefined, said(now.silent.map(o.title))],
  ]);
}

const db = (v: number | undefined) => (v === undefined ? undefined : Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` : 'silent');
const ms = (v: number | undefined) => (v === undefined ? undefined : `${Math.round(v)} ms`);

/** What capturing a profile changes against the one kept (none: everything is new). */
export function profileDifferences(was: DeviceProfile | undefined, now: DeviceProfile, o: { readonly tap: (id: string) => string }): Difference[] {
  const id = (p: DeviceProfile | undefined) => p && (p.identity?.length ? p.identity.map((i) => `${i.label} ${i.value}`).join(', ') : 'said nothing');
  const ccs = (p: DeviceProfile | undefined) => p?.ccs && said(p.ccs.effective.map((c) => `CC ${c.cc}`));
  return differences([
    ['identity', 'Says it is', id(was), id(now)],
    ['as', 'Probed as', was?.as, now.as],
    ['roles', 'Found to be', was && said(was.roles), said(now.roles)],
    ['channels', 'Sounds on channel', was && said(was.channels.map(String)), said(now.channels.map(String))],
    ['heardOn', 'Heard on', was && said(was.heardOn.map(o.tap)), said(now.heardOn.map(o.tap))],
    ['peak', 'Its peak', db(was?.sound?.peak), db(now.sound?.peak)],
    ['gain', 'Gain through it', db(was?.through?.gainDb), db(now.through?.gainDb)],
    ['through', 'Latency through it', ms(was?.through?.latencyMs), ms(now.through?.latencyMs)],
    ['latency', 'Its notes sound after', ms(was?.latencyMs), ms(now.latencyMs)],
    ['programs', 'Programs that change it', was?.programs && said(was.programs.changed.map(String)), now.programs && said(now.programs.changed.map(String))],
    ['silent', 'Programs silent', was?.programs && said(was.programs.silent.map(String)), now.programs && said(now.programs.silent.map(String))],
    ['ccs', 'CCs that change it', ccs(was), ccs(now)],
    ['answers', 'What it sent', was?.answers, now.answers],
  ]);
}
