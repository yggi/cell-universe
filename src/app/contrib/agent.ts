// What an agent may do through the bridge (decision 057): what only reads, the library at a glance, a query in the views'
// own language (decision 035), a page, the devices; then what changes the library, each change in its one history with
// an Undo (decision 062, `agent-changes.ts`). The link's own settings are a group of the Settings view, kept in this
// browser (decision 050).
import { MAX_ROWS, nearNames, overviewOf, pageAnswer, queryAnswer, said, type DevicePage } from '../../core';
import AgentSettings from '../settings/AgentSettings.svelte';
import { devices } from '../devices.svelte';
import { everyPage, pageNamed, remotes } from '../remotes.svelte';
import { session } from '../session.svelte';
import { agentChanges } from './agent-changes';
import { agentDevices } from './agent-devices';
import { agentSetups } from './agent-setups';
import { agentFeatures } from './agent-features';
import { agentPerform } from './agent-perform';
import { agentClock } from './agent-clock';
import { FIELDS } from './index';
import type { AgentTool, Provider } from './types';

const placeOf = (p: { readonly name: string }) => remotes.rootOf(p.name) ?? 'home';

/** The library, or why there is none to read. */
function open(): void {
  if (!session.library) throw new Error('The library isn’t open in the app yet: ask the person to open or start one.');
}

const overview: AgentTool = {
  name: 'library_overview',
  title: 'The library at a glance',
  description:
    'The person’s cell-universe library at a glance: how many pages of each kind (recording, score, instrument, processor, data, bundle, crate, device, repository, setup, prose) at home and in each repository, the most used tags, and the crates and bundles by name. Start here, then use library_query.',
  input: { type: 'object', properties: {}, additionalProperties: false },
  readOnly: true,
  run: () => {
    open();
    const o = overviewOf(everyPage(), placeOf);
    const repositories = session.pages.filter((p) => p.kind === 'repository').length;
    return said(`${o.pages} pages; ${repositories} ${repositories === 1 ? 'repository' : 'repositories'} beside home.`, o);
  },
};

const query: AgentTool = {
  name: 'library_query',
  title: 'Query the library',
  description: [
    'Runs a query over the library’s pages, in the app’s query language (SilverBullet’s shape), and gives each page’s name, title, kind and tags, and the fields selected:',
    '  <source> [where <conditions>] [order by <field> [desc], …] [limit <n>] [select <field>, …]',
    'The source: `page` for every page; a kind in the plural (recordings, scores, instruments, processors, data, bundles, crates, devices, repositories, setups, notes); a folder or a repository’s page (`repositories/cells`); or a kind from one (`scores from repositories/cells`).',
    'A condition: `<field> <op> <value>`, the ops = != < <= > >= `has` (a list holds it, or text contains it) and `~` (text contains it); a field alone is true when it is there and not empty; `not` before one; joined by `and` and `or` (`and` binds tighter). Text in double quotes.',
    'Fields: any frontmatter key, and the app’s own: length (seconds), rate, ch, bits, format, engine, category, folder, added, tags, layout, members, held, listed, place (home, or a repository’s page).',
    `It gives at most ${MAX_ROWS} rows and says how many pages answered.`,
    'Examples: `recordings where tags has "drums" and length < 1 order by length limit 20 select length, folder` · `instruments where engine = "circuit"` · `crates` · `page where tags has "industrial"`.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: { query: { type: 'string', description: 'The query, e.g. recordings where tags has "kick" order by length limit 20' } },
    required: ['query'],
    additionalProperties: false,
  },
  readOnly: true,
  run: (args) => {
    open();
    const r = queryAnswer(everyPage(), String(args.query), FIELDS);
    if ('problem' in r) throw new Error(`The query can’t be read: ${r.problem}.`);
    return said(`${r.total} pages answer it${r.total > r.rows.length ? `; the first ${r.rows.length} are given` : ''}.`, r.rows);
  },
};

const page: AgentTool = {
  name: 'library_page',
  title: 'Read a page',
  description:
    'A page of the library by its name (its path without .md, as library_query gives it): its frontmatter, which is what it is and where its file is, and its markdown body. A name that names no page is answered with the names nearest it.',
  input: {
    type: 'object',
    properties: { name: { type: 'string', description: 'The page’s name, e.g. recordings/kick-01' } },
    required: ['name'],
    additionalProperties: false,
  },
  readOnly: true,
  run: (args) => {
    open();
    const name = String(args.name).replace(/\.md$/, '');
    const p = pageNamed(name);
    if (!p) {
      const near = nearNames(everyPage(), name);
      throw new Error(`No page ${name}.${near.length ? ` Nearest: ${near.join(', ')}.` : ''}`);
    }
    return said(`${p.title}, a ${p.kind === 'prose' ? 'note' : p.kind}.`, pageAnswer(p, placeOf(p)));
  },
};

const deviceList: AgentTool = {
  name: 'devices',
  title: 'The devices',
  description:
    'The devices the library knows (each a page, with its driver) and whether each is plugged in now, on MIDI or audio; what is plugged in but not yet added; and whether this tab has been allowed MIDI. A device’s last snapshot is what it held when last read.',
  input: { type: 'object', properties: {}, additionalProperties: false },
  readOnly: true,
  run: () => {
    open();
    const known = devices.pages().map((d: DevicePage) => {
      const snap = devices.lastSnapshot(d);
      return {
        name: d.name,
        title: d.title,
        driver: d.driver,
        online: devices.online(d),
        ...(d.port ? { port: d.port } : {}),
        ...(d.audio ? { audio: d.audio } : {}),
        ...(snap ? { snapshot: { name: snap.name, taken: snap.taken } } : {}),
      };
    });
    const unadded = [
      ...devices.found.filter((f) => !devices.pageFor(f)).map((f) => ({ name: f.name, driver: f.driver.id, on: 'midi' })),
      ...devices.audio.filter((a) => !devices.pageForAudio(a) && !devices.companionOf(a)).map((a) => ({ name: a.name, driver: a.driver.id, on: 'audio' })),
    ];
    const midi = devices.midi
      ? 'MIDI is allowed in this tab.'
      : `MIDI isn’t allowed in this tab yet${devices.error ? ` (${devices.error})` : ''}: the person allows it from the Devices view.`;
    return said(`${known.filter((d) => d.online).length} of ${known.length} devices are plugged in. ${midi}`, { devices: known, unadded });
  },
};

export const agentProvider: Provider = {
  id: 'agent',
  settingGroups: [
    {
      id: 'agent',
      label: 'Agent',
      hint: 'Kept in this browser: an agent on this machine reaches the app through its bridge (decision 057).',
      order: 85,
      component: AgentSettings,
    },
  ],
  agentTools: [overview, query, page, deviceList, ...agentChanges, ...agentDevices, ...agentSetups, ...agentFeatures, ...agentPerform, ...agentClock],
};
