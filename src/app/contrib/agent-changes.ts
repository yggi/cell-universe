// What an agent may change through the bridge (decision 057's second step): tags on pages, a note, a crate and its
// members, a Circuit Tracks pack composed; each a change in the library's one history (decision 062), told to the person
// as a toast with its Undo and kept in the bell's list marked as the agent's; the history read, and a change of the
// agent's undone where its files are still as it left them. Only pages at home are changed; a repository's are read-only.
import {
  checkComposition,
  compositionOf,
  compositionPage,
  firstEmpty,
  fitsSlot,
  freeName,
  newComposition,
  newCrate,
  newNote,
  normalTags,
  place,
  said,
  slug,
  withMembers,
  withTags,
  SLOT_KINDS,
  type Composition,
  type LibraryFile,
  type LibraryPage,
  type SlotKind,
} from '../../core';
import { changes, undoAction, type Change, type Plan } from '../changes.svelte';
import { pageNamed, remotes } from '../remotes.svelte';
import { now, session } from '../session.svelte';
import type { AgentTool } from './types';

/** The most pages one call may change, so one mistake stays one an Undo can take back at a glance. */
export const AGENT_MAX_PAGES = 200;

const names: AgentTool['input'] = { type: 'array', items: { type: 'string' }, description: 'Pages by name, as library_query gives them' };

export function open(): void {
  if (!session.library || !session.store) throw new Error('The library isn’t open in the app yet: ask the person to open or start one.');
}

/** A page at home by name, or why not: none, or one in a repository, which is read-only. */
function homePage(name: string): LibraryPage {
  const n = name.replace(/\.md$/, '');
  if (remotes.rootOf(n)) throw new Error(`${n} is in the repository ${remotes.rootOf(n)}, which is read-only here.`);
  const p = session.library?.pages.get(n);
  if (!p) throw new Error(`No page ${n} at home.`);
  return p;
}

const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

/** A plan done as the agent's change: a task the person sees, a toast with its Undo, the change's id in the answer. */
export async function agentChange(doing: string, plan: () => Promise<Plan | null> | Plan | null): Promise<Change | null> {
  let failed: unknown;
  let made: Change | null = null;
  await session.task(doing, async () => {
    try {
      // read and written in one turn of the history's queue, so two calls at once each see the other's change
      const p = await changes.one(async () => {
        const p = await plan();
        made = p ? await changes.apply(p, 'agent') : null;
        return p;
      });
      session.said = made ? `The agent: ${p!.say}` : '';
      if (made) session.offer = undoAction(() => made?.id);
    } catch (e) {
      failed = e;
      throw e;
    }
  });
  if (failed) throw failed;
  return made;
}

const answer = (c: Change | null, unchanged: string, data?: Record<string, unknown>) =>
  c ? said(`${c.what} (change ${c.id}; undo it with undo_change).`, { change: c.id, ...data }) : said(unchanged, data ?? {});

const tagPages: AgentTool = {
  name: 'tag_pages',
  title: 'Tag pages',
  description: `Adds tags to pages at home and takes others off, as one change the person can undo. Tags are lowercase words, hyphens between them; at most ${AGENT_MAX_PAGES} pages a call.`,
  input: {
    type: 'object',
    properties: {
      pages: names,
      add: { type: 'array', items: { type: 'string' }, description: 'Tags to add' },
      remove: { type: 'array', items: { type: 'string' }, description: 'Tags to take off' },
    },
    required: ['pages'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    const pages = list(args.pages).map(homePage);
    if (!pages.length) throw new Error('No pages named.');
    if (pages.length > AGENT_MAX_PAGES) throw new Error(`${pages.length} pages: at most ${AGENT_MAX_PAGES} a call.`);
    const add = normalTags(list(args.add));
    const off = new Set(normalTags(list(args.remove)));
    if (!add.length && !off.size) throw new Error('Neither add nor remove names a tag.');
    const c = await agentChange('The agent is tagging…', async () => {
      const write: LibraryFile[] = [];
      for (const p of pages) {
        const was = await session.textOf(p.name);
        const r = withTags(was, [...p.tags.filter((t) => !off.has(t)), ...add]);
        if ('problem' in r) throw new Error(`${p.name}: ${r.problem}`);
        if (r.text !== was) write.push({ path: `${p.name}.md`, data: r.text });
      }
      const words = [add.length ? `+${add.join(', +')}` : '', off.size ? `−${[...off].join(', −')}` : ''].filter(Boolean).join(' ');
      return write.length ? { say: `${words} on ${write.length} page${write.length === 1 ? '' : 's'}.`, write } : null;
    });
    return answer(c, 'Every page already had those tags.');
  },
};

const writeNote: AgentTool = {
  name: 'write_note',
  title: 'Write a note',
  description: 'Writes a new note under notes/: a title and a markdown body (a ```query block in it is drawn live as a view). The answer names the page.',
  input: {
    type: 'object',
    properties: { title: { type: 'string', description: 'The note’s title' }, body: { type: 'string', description: 'Its markdown body' } },
    required: ['title'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    const title = String(args.title).trim();
    if (!title) throw new Error('A note needs a title.');
    let path = '';
    const c = await agentChange('The agent is writing a note…', () => {
      // its name chosen in the queue's turn, so two notes of one title at once take two names
      const f = newNote(title, session.taken, now(), typeof args.body === 'string' ? args.body : '');
      path = f.path;
      return { say: `Wrote the note ${title}.`, write: [f] };
    });
    return answer(c, 'Nothing was written.', { name: path.slice(0, -3) });
  },
};

const makeCrate: AgentTool = {
  name: 'make_crate',
  title: 'Make a crate',
  description: 'Makes a new crate under crates/: a title and the pages it holds, in order (any page but a device, at home or in a repository). The answer names the crate.',
  input: { type: 'object', properties: { title: { type: 'string', description: 'The crate’s title' }, members: names }, required: ['title'], additionalProperties: false },
  run: async (args) => {
    open();
    const title = String(args.title).trim();
    if (!title) throw new Error('A crate needs a title.');
    const members = memberNames(list(args.members));
    let path = '';
    const c = await agentChange('The agent is making a crate…', () => {
      const f = newCrate(title, members, session.taken, now());
      path = f.path;
      return { say: `Made the crate ${title} with ${members.length} page${members.length === 1 ? '' : 's'}.`, write: [f] };
    });
    return answer(c, 'Nothing was made.', { name: path.slice(0, -3) });
  },
};

/** Pages a crate may hold, each named as the library knows it; a device can't be one. */
function memberNames(asked: readonly string[]): string[] {
  if (asked.length > AGENT_MAX_PAGES) throw new Error(`${asked.length} pages: at most ${AGENT_MAX_PAGES} a call.`);
  return asked.map((n) => {
    const p = pageNamed(n.replace(/\.md$/, ''));
    if (!p) throw new Error(`No page ${n}.`);
    if (p.kind === 'device') throw new Error(`${p.name} is a device: a crate holds what is in the library.`);
    return p.name;
  });
}

const addToCrate: AgentTool = {
  name: 'add_to_crate',
  title: 'Add pages to a crate',
  description: 'Adds pages to a crate at home, at its end, as one change; pages it holds already stay where they are.',
  input: {
    type: 'object',
    properties: { crate: { type: 'string', description: 'The crate’s name' }, members: names },
    required: ['crate', 'members'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    const crate = homePage(String(args.crate));
    if (crate.kind !== 'crate') throw new Error(`${crate.name} is a ${crate.kind}, not a crate.`);
    const asked = memberNames(list(args.members));
    const c = await agentChange('The agent is filling a crate…', async () => {
      // the crate as it stands in the queue's turn, another call's members kept
      const fresh = homePage(crate.name);
      const members = fresh.kind === 'crate' ? fresh.members : [];
      const adding = asked.filter((n, i) => !members.includes(n) && asked.indexOf(n) === i);
      if (!adding.length) return null;
      const r = withMembers(await session.textOf(crate.name), [...members, ...adding]);
      if ('problem' in r) throw new Error(`${crate.name}: ${r.problem}`);
      return { say: `Added ${adding.length} page${adding.length === 1 ? '' : 's'} to ${crate.title}.`, write: [{ path: `${crate.name}.md`, data: r.text }] };
    });
    return answer(c, `${crate.title} holds them all already.`);
  },
};

const composePack: AgentTool = {
  name: 'compose_pack',
  title: 'Compose a Circuit Tracks pack',
  description: [
    'Composes a Circuit Tracks pack as a bundle page under packs/, or adds to one: samples are WAV recordings (64 slots, 196.6 s in all), patches Circuit Tracks instruments (128 slots), projects Circuit Tracks projects (64 slots).',
    'Each page named goes into the next empty slot of its kind. The answer gives what is wrong or odd with the pack as composed; the person builds it into a .circuittrackspack from its page, for Novation Components.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'A new pack’s title' },
      pack: { type: 'string', description: 'An existing pack to add to, by name, in place of a title' },
      samples: names,
      patches: names,
      projects: names,
    },
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    let out: { name: string; problems: unknown; warnings: unknown; seconds: number } | undefined;
    // the pack read, its slots chosen and its page written in one turn of the history's queue
    const made = await agentChange('The agent is composing a pack…', () => {
      const library = session.library!;
      let c: Composition;
      if (args.pack !== undefined) {
        const b = homePage(String(args.pack));
        if (b.kind !== 'bundle' || b.layout !== 'circuit-tracks/pack') throw new Error(`${b.name} is not a Circuit Tracks pack.`);
        c = compositionOf(b);
      } else {
        const title = String(args.title ?? '').trim();
        if (!title) throw new Error('Name a new pack’s title, or an existing pack.');
        c = { ...newComposition(title), bundle: freeName(`packs/${slug(title, 'pack')}`, session.taken) };
      }
      let placed = 0;
      for (const what of SLOT_KINDS as readonly SlotKind[]) {
        for (const n of list(args[what])) {
          const p = pageNamed(n.replace(/\.md$/, ''));
          if (!fitsSlot(p, what))
            throw new Error(
              `${n} can’t be one of a pack’s ${what}: only ${what === 'samples' ? 'WAV recordings' : what === 'patches' ? 'Circuit Tracks instruments' : 'Circuit Tracks projects'} can.`,
            );
          const slot = firstEmpty(c, what);
          if (slot < 0) throw new Error(`The pack’s ${what} are full.`);
          c = place(c, what, slot, p.name);
          placed++;
        }
      }
      const previous = args.pack !== undefined ? library.pages.get(c.bundle!) : undefined;
      const f = compositionPage(c, { added: now(), ...(previous?.kind === 'bundle' ? { previous } : {}) });
      const check = checkComposition(library, c);
      out = { name: f.path.slice(0, -3), problems: check.problems, warnings: check.warnings, seconds: Math.round(check.seconds * 10) / 10 };
      return { say: `${previous ? 'Added to' : 'Composed'} the pack ${c.title}: ${placed} page${placed === 1 ? '' : 's'} placed.`, write: [f] };
    });
    return answer(made, 'The pack is as it was.', out);
  },
};

const history: AgentTool = {
  name: 'library_changes',
  title: 'The library’s changes',
  description:
    'The library’s latest changes, the newest first, the person’s and the agent’s, each with its id, what it did, when, by whom, the files it touched and whether it is undone. The app keeps the last 50 of this visit.',
  input: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 50, description: 'How many, 20 if not said' } }, additionalProperties: false },
  readOnly: true,
  run: (args) => {
    const n = typeof args.limit === 'number' ? args.limit : 20;
    const rows = changes.list.slice(0, n).map((c) => ({
      id: c.id,
      what: c.what,
      at: c.at.toISOString(),
      by: c.by,
      ...(c.device ? { device: true } : { files: c.before.map((b) => b.path) }),
      undone: c.undone,
    }));
    return said(`${changes.list.length} changes kept; ${changes.list.filter((c) => !c.undone).length} can be undone.`, rows);
  },
};

const undo: AgentTool = {
  name: 'undo_change',
  title: 'Undo a change',
  description:
    'Undoes one of the agent’s own changes by its id, putting back what its files held before. It is refused where a file was changed since, or where the change is the person’s: the person undoes those from the bell in the app.',
  input: {
    type: 'object',
    properties: { id: { type: 'integer', minimum: 1, description: 'The change’s id, as its answer or library_changes gives it' } },
    required: ['id'],
    additionalProperties: false,
  },
  run: async (args) => {
    open();
    const c = changes.get(Number(args.id));
    if (!c) throw new Error(`No change ${args.id} is kept: library_changes lists those that are.`);
    if (c.by !== 'agent') throw new Error(`Change ${c.id} is the person’s (${c.what}): they undo it from the bell.`);
    let failed: unknown;
    let text = '';
    await session.task('The agent is undoing…', async () => {
      try {
        text = await changes.undo(c.id, 'agent');
        session.said = `The agent: ${text}`;
      } catch (e) {
        failed = e;
        throw e;
      }
    });
    if (failed) throw failed;
    return said(`${text}.`, { change: c.id });
  },
};

export const agentChanges: readonly AgentTool[] = [tagPages, writeNote, makeCrate, addToCrate, composePack, history, undo];
