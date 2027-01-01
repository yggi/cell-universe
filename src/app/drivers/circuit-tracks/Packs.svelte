<script lang="ts">
  // The packs on a Circuit Tracks (decision 225): its packs listed on a press, since reading them stops what it plays; one
  // opened to its slots as the device counts them, each taken into the library or given what the library has; a project's
  // patterns and scenes likewise; the pack itself taken, sent, backed up, put back and erased.
  import { compositionOf, fitsSlot, isCircuitPatch, isItem, PACK_LAYOUT, packLabel, patternBlock, patternLabel, readPatterns, readScenes, type DevicePage } from '../../../core';
  import { Segmented } from '@yggi/cell-ui/ui';
  import { devices } from '../../devices.svelte';
  import { dialogs } from '../../dialogs.svelte';
  import { fileOf } from '../../page-file';
  import { session } from '../../session.svelte';
  import { isOwnPatch, isProject, keepsOwn, packs } from './packs.svelte';
  import ProjectGrid from './ProjectGrid.svelte';
  import { hasSong, saveParts, type Part } from './project-parts';

  let { page }: { page: DevicePage } = $props();
  type What = 'projects' | 'patches' | 'samples' | 'own';

  const online = $derived(!!devices.foundFor(page));
  const now = $derived(packs.of(page));
  const ready = $derived(online && !now.busy && !session.busy && !devices.reading && !devices.pull);
  const open = $derived(now.open);
  const own = $derived(keepsOwn(page));
  let what = $state<What>('projects');
  let chosen = $state<number | null>(null);
  let backupOf = $state('');

  const KINDS = $derived([
    { value: 'projects' as const, label: 'Projects' },
    { value: 'patches' as const, label: 'Patches' },
    { value: 'samples' as const, label: 'Samples' },
    ...(own ? [{ value: 'own' as const, label: 'Own-synth patches' }] : []),
  ]);
  const ONE: Record<What, string> = { projects: 'project', patches: 'patch', samples: 'sample', own: 'own-synth patch' };

  /** Each slot of the kind shown: its name, or undefined where it holds nothing. */
  const slots = $derived.by((): (string | undefined)[] => {
    if (!open) return [];
    if (what === 'projects' || what === 'samples') {
      const by = new Map(open.files[what].map((f) => [f.n, f.label || `${what === 'projects' ? 'Project' : 'Sample'} ${f.n + 1}`]));
      return Array.from({ length: 64 }, (_, n) => by.get(n));
    }
    return Array.from({ length: 128 }, (_, n) => {
      const name = packs.patchName(page, n, what === 'own');
      return name === '' ? `Patch ${n + 1}` : name;
    });
  });
  const has = $derived(chosen !== null && slots[chosen] !== undefined);
  const backups = $derived(open ? packs.backups(page, open.pack) : []);
  const backup = $derived(backups.find((b) => b.page.name === backupOf) ?? backups[0]);
  const free = $derived(Array.from({ length: 31 }, (_, i) => i + 1).filter((n) => !now.packs?.some((p) => p.pack === n)));
  const when = (taken: string) => new Date(taken).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const count = (n: number) => `${n} file${n === 1 ? '' : 's'}`;

  const show = (pack: number) => {
    chosen = null;
    return open?.pack === pack ? packs.close(page) : packs.open(page, pack);
  };
  const choose = (n: number) => {
    chosen = chosen === n ? null : n;
    packs.lookAway(page);
  };

  const pageOf = (name: string | undefined) => (name ? session.library?.pages.get(name) : undefined);

  /** Something of the library put in the slot chosen. */
  async function put(n: number) {
    const fits = { projects: isProject, patches: isCircuitPatch, samples: (p: Parameters<typeof fitsSlot>[0]) => fitsSlot(p, 'samples'), own: isOwnPatch }[what];
    const names = await dialogs.pick({ title: `Put in ${ONE[what]} ${n + 1}`, body: `A ${ONE[what]} of the library, put on ${page.title}.`, fits, confirm: 'Next' });
    const from = pageOf(names?.[0]);
    if (!from) return;
    if (what === 'projects' && isProject(from)) await packs.putProject(page, n, from);
    else if (what === 'samples' && isItem(from)) await packs.putSample(page, n, from);
    else if (isItem(from)) await packs.putPatch(page, n, from, what === 'own');
  }

  /** A pack of the library sent, in the place of one on the device or as a new one. */
  async function send(pack: number | null) {
    const names = await dialogs.pick({
      title: `Send a pack to ${page.title}`,
      body: pack === null ? 'A pack of the library, as a new pack of the device.' : `A pack of the library, in the place of ${packs.title(page, pack)}.`,
      fits: (p) => p.kind === 'bundle' && p.layout === PACK_LAYOUT && Object.values(compositionOf(p).slots).some((s) => s.some(Boolean)),
      confirm: 'Next',
    });
    const from = pageOf(names?.[0]);
    if (from?.kind !== 'bundle') return;
    const to =
      pack ??
      Number(
        (await dialogs.choose({
          title: `Which pack does “${from.title}” become?`,
          body: 'The places with no pack in them.',
          choices: free.map((n) => ({ id: String(n), label: `Pack ${n}` })),
          value: String(free[0]),
          confirm: 'Next',
        })) ?? 0,
      );
    if (to) await packs.sendPack(page, to, from);
  }

  /** A project of the library, its bytes read, to take a pattern or a scene from. */
  async function project(title: string) {
    const names = await dialogs.pick({ title, body: 'The project it is in: one of the library.', fits: isProject, confirm: 'Next' });
    const from = pageOf(names?.[0]);
    return from && isProject(from) ? { title: from.title, ncs: await fileOf(from) } : null;
  }
  async function putPattern(track: number, index: number) {
    const from = await project('Put a pattern of a project here');
    const all = from && readPatterns(from.ncs);
    if (!from || !all || 'problem' in all) return;
    const kin = all.filter((p) => p.track >= 4 === track >= 4 && p.notes.length);
    const id = await dialogs.choose({
      title: `Which pattern of “${from.title}”?`,
      body: kin.length ? `Those of its ${track >= 4 ? 'drums' : 'synths and MIDI tracks'} with notes in them.` : 'None of them has notes that fit this track.',
      choices: kin.map((p, i) => ({ id: String(i), label: patternLabel(p), hint: `${p.notes.length} notes` })),
      confirm: 'Next',
    });
    const p = id === null ? undefined : kin[Number(id)];
    if (p) await packs.putPattern(page, index, p, track, patternBlock(from.ncs, p.track, p.index), from.title);
  }
  async function putScore(track: number, index: number) {
    const names = await dialogs.pick({
      title: 'Put a score here',
      body: 'Its notes as steps of sixteenths; more than two bars go on in the patterns after it.',
      fits: (p) => isItem(p) && p.kind === 'score' && p.format === 'midi',
      confirm: 'Next',
    });
    const from = pageOf(names?.[0]);
    if (from && isItem(from)) await packs.putScore(page, track, index, from);
  }
  async function putScene(to: number, over: boolean) {
    const from = await project('Put a scene of a project here');
    if (!from) return;
    const used = readScenes(from.ncs).filter((s) => s.used);
    const id = await dialogs.choose({
      title: `Which scene of “${from.title}”?`,
      body: used.length ? 'The patterns it plays go with it.' : 'It has no scenes.',
      choices: used.map((s) => ({ id: String(s.index), label: `Scene ${s.index + 1}` })),
      confirm: 'Next',
    });
    if (id !== null) await packs.putScene(page, to, from.ncs, Number(id), from.title, over);
  }
  const partLabel = (ncs: Uint8Array, p: Part) => {
    if (p.kind === 'scene') return `Scene ${p.index + 1}`;
    const all = readPatterns(ncs);
    return 'problem' in all ? '' : patternLabel(all[p.track * 8 + p.index]!);
  };
  const empty = (ncs: Uint8Array, p: Part) => {
    if (p.kind === 'scene') return !readScenes(ncs)[p.index]!.used;
    const all = readPatterns(ncs);
    return 'problem' in all || !all[p.track * 8 + p.index]!.notes.length;
  };
</script>

<section class="packs" aria-label="Packs">
  {#if !online}<p class="soft small">Plug in {page.title} to see its packs.</p>{/if}
  {#if now.problem}
    <p class="warn small">
      {now.problem}.
      {#if packs.blocked(page)}<button type="button" class="small" disabled={!ready} onclick={() => void packs.endOther(page)}>End that session</button>{/if}
    </p>
  {/if}
  <div class="bar">
    <button type="button" class:primary={!now.packs} disabled={!ready} onclick={() => void packs.read(page)}>{now.busy || (now.packs ? 'Read again' : 'Read its packs')}</button>
    {#if now.packs}<button type="button" disabled={!ready || !free.length} onclick={() => void send(null)}>Send a pack…</button>{/if}
    <span class="soft small">It stops playing while it is read. Save its project first, and close Novation Components.</span>
  </div>

  {#each now.packs ?? [] as p (p.pack)}
    {@const on = open?.pack === p.pack}
    <div class="pack" class:on>
      <button type="button" class="name" aria-expanded={on} disabled={!ready} onclick={() => void show(p.pack)}>
        <span class="num">{p.pack || '·'}</span>
        {p.pack ? packLabel(p.name) : 'Internal memory'}
        {#if now.loaded === p.pack}<span class="soft small">loaded</span>{/if}
      </button>
      {#if on && open}
        <div class="bar">
          <button type="button" disabled={!ready} onclick={() => void packs.takePack(page, p.pack)}>Take into the library</button>
          <button type="button" disabled={!ready} onclick={() => void packs.backUp(page, p.pack)}>Back up</button>
          {#if p.pack}
            <button type="button" disabled={!ready} onclick={() => void send(p.pack)}>Replace…</button>
            <button
              type="button"
              disabled={!ready || now.loaded === p.pack}
              title={now.loaded === p.pack ? 'Load another pack on it first' : undefined}
              onclick={() => void packs.erasePack(page, p.pack)}
            >
              Erase
            </button>
          {/if}
        </div>
        {#if backup}
          <div class="bar">
            <label class="small">
              Backup
              <select value={backup.page.name} onchange={(e) => (backupOf = e.currentTarget.value)} aria-label="A backup">
                {#each backups as b (b.page.name)}<option value={b.page.name}>{when(b.page.taken)}, {count(b.files.length)}</option>{/each}
              </select>
            </label>
            <button type="button" disabled={!ready} onclick={() => void packs.putBack(page, p.pack, backup)}>Put it back</button>
          </div>
        {/if}
        <Segmented
          small
          label="What is in it"
          value={what}
          options={KINDS}
          onchange={(v) => {
            what = v;
            chosen = null;
            packs.lookAway(page);
          }}
        />
        <div class="bar act">
          {#if chosen === null}
            <span class="soft small">Choose a slot.</span>
          {:else}
            {@const n = chosen}
            <span>{ONE[what][0]!.toUpperCase()}{ONE[what].slice(1)} {n + 1}{has ? ` · ${slots[n]}` : ''}</span>
            {#if has}
              {#if what === 'projects' && now.project?.n !== n}
                <button type="button" disabled={!ready} onclick={() => void packs.look(page, n)}>Patterns and scenes</button>
              {/if}
              <button type="button" disabled={!ready} onclick={() => void packs.take(page, what, n)}>Take</button>
            {/if}
            {#if p.pack || what === 'projects'}
              <button type="button" disabled={!ready} onclick={() => void put(n)}>{has ? 'Replace…' : 'Put…'}</button>
              {#if has}<button type="button" disabled={!ready} onclick={() => void packs.erase(page, what, n)}>Erase</button>{/if}
            {/if}
          {/if}
        </div>
        {#if now.project && now.project.n === chosen}
          {@const ncs = now.project.bytes}
          <ProjectGrid {ncs}>
            {#snippet act(part)}
              {@const none = empty(ncs, part)}
              <span>{partLabel(ncs, part)}</span>
              {#if !none}<button type="button" disabled={!ready} onclick={() => void saveParts(ncs, [part], { page: page.name, title: slots[chosen!] })}>Save as score</button>{/if}
              {#if part.kind === 'pattern'}
                <button type="button" disabled={!ready} onclick={() => void putScore(part.track, part.index)}>Put a score…</button>
                <button type="button" disabled={!ready} onclick={() => void putPattern(part.track, part.index)}>Put a pattern…</button>
              {:else}
                <button type="button" disabled={!ready} onclick={() => void putScene(part.index, !none)}>Put a scene…</button>
              {/if}
            {/snippet}
          </ProjectGrid>
          {#if hasSong(ncs)}
            <div class="bar">
              <button type="button" disabled={!ready} onclick={() => void saveParts(ncs, 'song', { page: page.name, title: slots[chosen!] })}>Save the song as a score</button>
            </div>
          {/if}
        {/if}
        <div class="slots" role="group" aria-label={KINDS.find((k) => k.value === what)!.label}>
          {#each slots as name, n (n)}
            <button
              type="button"
              class="slot"
              class:has={name !== undefined}
              aria-pressed={chosen === n}
              aria-label="{n + 1} {name ?? 'empty'}"
              title={name}
              onclick={() => choose(n)}
            >
              <span class="num">{n + 1}</span><span class="label">{name ?? ''}</span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {/each}
</section>

<style>
  .packs,
  .pack {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }
  .pack.on {
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--line);
  }
  p {
    margin: 0;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
  }
  .bar label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .act {
    min-height: 2.2rem;
  }
  .name {
    display: flex;
    gap: 0.7rem;
    align-items: baseline;
    justify-content: flex-start;
    text-align: left;
    background: none;
    border-color: transparent;
  }
  .pack.on .name {
    font-weight: 600;
  }
  .num {
    min-width: 1.6rem;
    color: var(--soft);
    font-size: 0.8rem;
    text-align: right;
  }
  .slots {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr));
    gap: 0.3rem;
  }
  .slot {
    display: flex;
    gap: 0.4rem;
    align-items: baseline;
    justify-content: flex-start;
    min-width: 0;
    padding: 0.3rem 0.5rem 0.3rem 0.2rem;
    font-size: 0.85rem;
    background: none;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .slot.has {
    background: var(--raise);
    border-color: var(--line-strong);
  }
  .slot .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .slot[aria-pressed='true'] {
    color: var(--accent-ink);
    background: var(--accent);
    border-color: var(--accent);
  }
  .slot[aria-pressed='true'] .num {
    color: inherit;
  }
  .small {
    font-size: 0.85rem;
  }
  .soft {
    color: var(--soft);
  }
  .warn {
    color: var(--warn);
  }
</style>
