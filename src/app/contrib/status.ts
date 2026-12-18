// How the app stands, as lamps (decision 089): the MIDI, the clock, what plays, the current setup's wires, what the app
// is doing, the problems, the notices, where the library is kept, its storage, its format and the app's version. Each
// is grey while all is well, the hairline while it works or is live, amber to look at and red to warn; the
// annunciator, the gauges, the bar's system tab and the agent's `status_read` all read these.
import { FORMAT, isSnapshot, said, stateOf } from '../../core';
import { agent } from '../agent.svelte';
import { clocks } from '../clock.svelte';
import { devices } from '../devices.svelte';
import { seconds, lengthOf } from '../kinds';
import { notices } from '../notify.svelte';
import { playback } from '../playback.svelte';
import { hrefOf, pageHref, tierHref } from '../route.svelte';
import { session } from '../session.svelte';
import { setups } from '../setups.svelte';
import { sidebar } from '../sidebar.svelte';
import { update } from '../update.svelte';
import { isIcon, type IconName } from '../icons';
import { KIND, KIND_ORDER } from '../kinds';
import { route, VIEWS } from '../route.svelte';
import { library as libraryProvider } from './library';
import type { Lamp, LampAction, Provider } from './types';

/** One of the library's own actions, run by its id. */
const libraryAction = (id: string) => void (libraryProvider.actions?.find((a) => a.id === id)?.run as (() => unknown) | undefined)?.();

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const GB = 1024 ** 3;
const size = (b: number) => (b >= GB ? `${(b / GB).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);
const ago = (iso: string | undefined): string => {
  if (!iso) return 'not yet';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  return m < 1 ? 'now' : m < 60 ? `${m} min` : m < 60 * 24 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
};

function midi(): Lamp {
  const n = devices.found.length;
  if (devices.error) return { id: 'midi', label: 'MIDI', state: 'warn', value: 'error', says: `MIDI: ${devices.error}`, href: hrefOf('devices'), order: 10 };
  if (!devices.midi) return { id: 'midi', label: 'MIDI', state: 'off', value: 'off', says: 'MIDI is not connected.', href: hrefOf('devices'), order: 10 };
  return { id: 'midi', label: 'MIDI', state: 'normal', value: String(n), says: `MIDI connected, ${plural(n, 'device')} answering.`, href: hrefOf('devices'), order: 10 };
}

function clock(): Lamp {
  const run = clocks.run;
  const chosen = clocks.chosen;
  const leader = chosen ? setups.title(chosen.leader) : undefined;
  if (run)
    return {
      id: 'clock',
      label: 'Clock',
      state: 'live',
      value: String(run.bpm),
      unit: 'BPM',
      detail: `${leader ?? 'this computer'} leads`,
      says: `The clock runs at ${run.bpm} BPM, ${leader ?? 'this computer'} leading.`,
      beat: 60_000 / run.bpm,
      href: hrefOf('setups'),
      order: 20,
    };
  if (chosen)
    return {
      id: 'clock',
      label: 'Clock',
      state: 'normal',
      value: chosen.tempo !== undefined ? String(chosen.tempo) : 'set',
      unit: chosen.tempo !== undefined ? 'BPM' : undefined,
      detail: `${leader} leads`,
      says: `The clock is ${leader}'s, not running.`,
      href: hrefOf('setups'),
      order: 20,
    };
  return { id: 'clock', label: 'Clock', state: 'off', value: 'none', detail: 'nobody leads', says: 'Nobody leads the clock.', href: hrefOf('setups'), order: 20 };
}

function playing(): Lamp {
  const now = playback.now;
  if (!now) return { id: 'play', label: 'Play', state: 'off', value: 'still', says: 'Nothing plays.', open: () => sidebar.toggle('audio'), order: 30 };
  return {
    id: 'play',
    label: 'Play',
    state: 'live',
    value: now.title,
    detail: now.through,
    says: `Playing ${now.title}${now.through ? ` through ${now.through}` : ''}.`,
    open: () => sidebar.toggle('audio'),
    order: 30,
  };
}

function wires(): Lamp {
  const setup = setups.current();
  const plugged = setups.plugged();
  const all = setups.graph(setup).wires;
  const state = (w: (typeof all)[number]) => stateOf(w, plugged, setups.checks[w.key]);
  const failed = all.filter((w) => state(w) === 'failed').length;
  const verified = all.filter((w) => state(w) === 'verified').length;
  const base = { id: 'wires', label: 'Wires', unit: `/ ${all.length}`, level: all.length ? verified / all.length : undefined, href: hrefOf('setups'), order: 40 } as const;
  if (setups.checking) return { ...base, state: 'working', value: String(verified), detail: 'checking', says: `Checking a wire: ${verified} of ${all.length} found working.` };
  if (failed) return { ...base, state: 'warn', value: String(verified), detail: `${failed} failed`, says: `${plural(failed, 'wire')} of the current setup failed its check.` };
  if (!all.length) return { ...base, state: 'off', value: '0', unit: undefined, says: 'No wire: nothing is plugged in.' };
  return {
    ...base,
    state: 'normal',
    value: String(verified),
    detail: `${all.length - verified} not checked`,
    says: `${verified} of ${all.length} wires of the current setup checked.`,
  };
}

function work(): Lamp {
  if (!session.busy) return { id: 'work', label: 'Work', state: 'off', value: 'idle', says: 'The app is idle.', open: () => sidebar.toggle('system'), order: 50 };
  return {
    id: 'work',
    label: 'Work',
    state: 'working',
    value: String(session.tasks.length || 1),
    detail: session.progress,
    says: `Working: ${session.progress}.`,
    open: () => sidebar.toggle('system'),
    order: 50,
  };
}

function problems(): Lamp {
  // the ones shown, not those ignored (decision 174)
  const shown = session.shownProblems;
  const unread = shown.filter((p) => p.page).length;
  const app = shown.length - unread;
  const n = shown.length;
  if (!n) return { id: 'problems', label: 'Problems', state: 'off', value: 'none', says: 'No problem.', open: () => sidebar.show('system'), order: 60 };
  return {
    id: 'problems',
    label: 'Problems',
    state: 'warn',
    value: String(n),
    says: [unread ? `${plural(unread, 'page')} could not be read` : '', app ? `${plural(app, 'problem')} in the app` : ''].filter(Boolean).join('; ') + '.',
    open: () => sidebar.show('system'),
    order: 60,
  };
}

function told(): Lamp {
  const worst = notices.worstUnread;
  const n = notices.unread;
  const state = worst === 'error' ? 'warn' : worst === 'warn' ? 'look' : 'off';
  return {
    id: 'notices',
    label: 'Notices',
    state,
    value: n ? String(n) : 'read',
    says: n ? `${plural(n, 'notice')} not yet read.` : 'Every notice read.',
    open: () => sidebar.toggle('system'),
    order: 70,
  };
}

function kept(): Lamp {
  const b = session.backend;
  const m = session.mirror;
  if (b?.problem)
    return { id: 'sync', label: 'Sync', state: 'warn', value: 'failed', says: `Keeping the library in ${b.space}: ${b.problem}`, open: () => sidebar.toggle('system'), order: 80 };
  if (b?.syncing) return { id: 'sync', label: 'Sync', state: 'working', value: 'now', says: `Syncing with ${b.space}.`, order: 80 };
  if (b) return { id: 'sync', label: 'Sync', state: 'normal', value: ago(b.synced), says: `Kept in SilverBullet at ${b.space}, synced ${ago(b.synced)} ago.`, order: 80 };
  if (m && !m.granted)
    return { id: 'sync', label: 'Sync', state: 'look', value: 'ask', says: `The mirror ${m.folder.name} waits to be allowed again.`, href: hrefOf('repositories'), order: 80 };
  if (m) return { id: 'sync', label: 'Sync', state: 'normal', value: ago(m.synced), says: `Mirrored to ${m.folder.name}, synced ${ago(m.synced)} ago.`, order: 80 };
  return { id: 'sync', label: 'Sync', state: 'off', value: 'here', says: 'Kept in this browser alone.', order: 80 };
}

function storage(): Lamp {
  // the library's pages and its format with where it is kept (decision 174): what it holds, in how much room
  const lib = session.library;
  const pages = lib?.pages.size ?? 0;
  const old = !!lib?.format && lib.format !== FORMAT;
  const s = session.storage;
  const held = `${plural(pages, 'page')}${old ? `, ${lib!.format}: an upgrade waits` : ''}`;
  if (!s?.quota)
    return {
      id: 'storage',
      label: 'Storage',
      state: old ? 'look' : 'off',
      value: String(pages),
      unit: 'pages',
      detail: held,
      says: `${held}; how much this browser keeps is not known.`,
      order: 100,
    };
  const level = (s.used ?? 0) / s.quota;
  return {
    id: 'storage',
    label: 'Storage',
    state: level > 0.9 ? 'warn' : level > 0.75 || old ? 'look' : 'normal',
    value: size(s.used ?? 0),
    unit: `of ${size(s.quota)}`,
    level,
    detail: `${plural(pages, 'page')} · ${s.persisted ? 'kept' : 'may be cleared'}`,
    says: `${held}; ${size(s.used ?? 0)} of ${size(s.quota)} used in this browser${s.persisted ? '' : ', which may clear it'}.`,
    order: 100,
  };
}

/** The setup loaded (decision 096), or what is plugged in now: its devices here of those it needs. */
function setup(): Lamp {
  const page = setups.loadedPage();
  const expected = [...setups.expected()];
  const here = expected.filter((n) => {
    const d = session.library?.pages.get(n);
    return d?.kind === 'device' && devices.online(d as Parameters<typeof devices.online>[0]);
  }).length;
  const missing = expected.length - here;
  const title = page?.title ?? 'Now';
  return {
    id: 'setup',
    label: 'Setup',
    state: missing ? 'look' : page ? 'normal' : 'off',
    value: title,
    detail: expected.length ? `${here} of ${expected.length} devices here` : 'what is plugged in',
    says: page ? `${title} is loaded${missing ? `; ${plural(missing, 'device')} it needs not here` : ''}.` : 'No setup is loaded: the setup is what is plugged in now.',
    href: page ? pageHref(page) : hrefOf('setups', 'now'),
    order: 35,
  };
}

/** One tile a head of the library (decision 174): how many pages of its kinds, where its view is. */
function heads(): Lamp[] {
  const pages = session.pages;
  const out: Lamp[] = [];
  VIEWS.forEach((v, i) => {
    if (!['Static', 'Transform', 'Hold'].includes(v.group) || v.id === 'devices') return;
    const kinds = KIND_ORDER.filter((k) => KIND[k].view === v.id);
    if (!kinds.length) return;
    const mine = pages.filter((p) => kinds.includes(p.kind) && !isSnapshot(p));
    const audio = v.id === 'recordings' ? mine.reduce((t, p) => t + (lengthOf(p) ?? 0), 0) : 0;
    out.push({
      id: v.id,
      label: v.label,
      state: mine.length ? 'normal' : 'off',
      value: String(mine.length),
      detail: audio ? seconds(audio) : undefined,
      says: `${plural(mine.length, KIND[kinds[0]!].code === 'REC' ? 'recording' : 'page')} in ${v.label}${audio ? `, ${seconds(audio)} of audio` : ''}.`,
      href: hrefOf(v.id),
      icon: KIND[kinds[0]!].icon,
      group: 'library',
      order: 200 + i,
    });
  });
  const tags = new Set(pages.flatMap((p) => p.tags));
  out.push({
    id: 'tags',
    label: 'Tags',
    state: tags.size ? 'normal' : 'off',
    value: String(tags.size),
    says: `${plural(tags.size, 'tag')} on the library's pages.`,
    href: hrefOf('tags'),
    icon: 'tag',
    group: 'library',
    order: 290,
  });
  return out;
}

function others(): Lamp[] {
  const out: Lamp[] = [];
  out.push(
    update.newer
      ? {
          id: 'update',
          label: 'Update',
          state: 'look',
          value: 'ready',
          says: 'A new version of the app is ready: reload to take it.',
          open: () => sidebar.toggle('system'),
          order: 110,
        }
      : { id: 'update', label: 'Update', state: 'off', value: 'current', says: 'The app is current.', order: 110 },
  );
  out.push(
    agent.state === 'linked'
      ? {
          id: 'agent',
          label: 'Agent',
          state: 'normal',
          value: String(agent.calls),
          says: `An agent is linked; ${plural(agent.calls, 'call')}.`,
          href: hrefOf('settings'),
          order: 120,
        }
      : { id: 'agent', label: 'Agent', state: 'off', value: 'off', says: 'No agent is linked.', href: hrefOf('settings'), order: 120 },
  );
  return out;
}

/**
 * What each lamp is on the status grid (decision 174): its icon, chosen by how it stands where that says more, its
 * section (decision 139's tiers: what things do, how they are set up, what they are), and what can be done from it.
 */
function adorned(l: Lamp): Lamp {
  const go = (label: string, href: string, icon?: IconName): LampAction => ({ label, href, ...(icon ? { icon } : {}) });
  switch (l.id) {
    case 'clock':
      return {
        ...l,
        icon: 'clock',
        group: 'use',
        actions: clocks.chosen
          ? [clocks.run ? { label: 'Stop the clock', icon: 'stop', run: () => clocks.halt() } : { label: 'Start the clock', icon: 'play', run: () => clocks.begin('top') }]
          : [],
      };
    case 'play':
      return { ...l, icon: playback.now ? 'speaker' : 'play', group: 'use', actions: playback.now ? [{ label: 'Stop', icon: 'stop', run: () => playback.stop() }] : [] };
    case 'work':
      return { ...l, icon: 'sync', group: 'use' };
    case 'setup':
      return {
        ...l,
        icon: 'setup',
        group: 'edit',
        actions: [
          go('Its routes', setups.loadedPage() ? tierHref(setups.loadedPage()!, 'routes') : hrefOf('setups', 'now', 'routes'), 'plug'),
          go('Every setup', hrefOf('setups'), 'list'),
          go('Checks', hrefOf('checks'), 'flag'),
        ],
      };
    case 'wires':
      return { ...l, icon: 'plug', group: 'edit', actions: [go('Checks', hrefOf('checks'), 'flag'), go('Soundcheck', hrefOf('soundcheck'), 'gain')] };
    case 'midi':
      return { ...l, icon: 'midi', group: 'manage', actions: [go('MIDI log', hrefOf('midi'), 'log'), go('Devices', hrefOf('devices'), 'device')] };
    case 'problems':
      return { ...l, icon: 'flag', group: 'manage', actions: session.shownProblems.length ? [{ label: 'Ignore all', icon: 'close', run: () => session.ignoreProblems() }] : [] };
    case 'notices':
      return { ...l, icon: 'note', group: 'manage', actions: notices.unread ? [{ label: 'Clear', icon: 'close', run: () => notices.clear() }] : [] };
    case 'sync':
      return {
        ...l,
        icon: 'sync',
        group: 'manage',
        actions:
          session.mirror || session.backend ? [{ label: 'Sync now', icon: 'sync', run: () => libraryAction('sync') }] : [go('Repositories', hrefOf('repositories'), 'repository')],
      };
    case 'storage':
      return {
        ...l,
        icon: 'file',
        group: 'manage',
        actions: [
          ...(session.storage && !session.storage.persisted ? [{ label: 'Ask the browser to keep it', icon: 'keep' as const, run: () => session.keep() }] : []),
          { label: 'Export the library', icon: 'export', run: () => libraryAction('export') },
        ],
      };
    case 'update':
      return { ...l, icon: 'down', group: 'manage', actions: update.newer ? [{ label: 'Reload', icon: 'undo', run: () => update.reload() }] : [] };
    case 'agent':
      return { ...l, icon: 'sparkle', group: 'manage' };
    case 'recordings':
      return {
        ...l,
        actions: [
          { label: 'Record', icon: 'record', run: () => route.go('record') },
          { label: 'Import files', icon: 'import', run: () => route.go('import') },
        ],
      };
    case 'scores':
      return { ...l, actions: [{ label: 'Import files', icon: 'import', run: () => route.go('import') }] };
    case 'crates':
      return { ...l, actions: [{ label: 'New crate', icon: 'plus', run: () => libraryAction('crate') }] };
    case 'bundles':
      return { ...l, actions: [{ label: 'New bundle', icon: 'plus', run: () => libraryAction('bundle') }, go('Compose a pack', hrefOf('compose'), 'compose')] };
    default:
      return l;
  }
}

const all = (): Lamp[] =>
  [midi(), clock(), playing(), setup(), wires(), work(), problems(), told(), kept(), storage(), ...others(), ...heads()].map((l) => {
    const a = adorned(l);
    // an icon a name the app doesn't draw is left off
    return a.icon && !isIcon(a.icon) ? { ...a, icon: undefined } : a;
  });

export const status: Provider = {
  id: 'status',
  lamps: all,
  agentTools: [
    {
      name: 'status_read',
      title: 'How the app stands',
      description:
        'How the person’s cell-universe app stands now, as its annunciator shows it: each lamp (MIDI, the clock, what plays, the current setup’s wires, what the app is doing, problems, notices, where the library is kept, storage, the version, the agent) with its state (off, normal, working, live, look, warn), its reading and a sentence. Read it first to see what needs a look.',
      input: { type: 'object', properties: {}, additionalProperties: false },
      readOnly: true,
      run: () => {
        const lamps = all().map(({ id, label, state, value, unit, says }) => ({ id, label, state, ...(value !== undefined ? { value } : {}), ...(unit ? { unit } : {}), says }));
        const asking = lamps.filter((l) => l.state === 'warn' || l.state === 'look');
        return said(asking.length ? asking.map((l) => l.says).join(' ') : 'All is well: nothing asks for a look.', lamps);
      },
    },
  ],
};
