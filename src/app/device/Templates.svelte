<script lang="ts">
  // A device's Edit › Controls › Templates: its configurable controls' templates as its last read brought them (a Circuit
  // Tracks' 8 MIDI templates, a controller's custom modes), every driver's told alike (`core/devices/templates.ts`): one
  // chosen at a time, each control what it sends, on which channel, over which range; kept as a page of its own, and the
  // pages kept for its driver listed. Where a cable of its setup leads a track of it to another device, what each control
  // is there, by that device's names (decision 219). One kept as a page is put on the device where its driver writes them
  // (decision 225), what it holds kept first.
  import {
    cabledTo,
    driverFor,
    freeTitle,
    isItem,
    landsAs,
    landsWords,
    templateFolder,
    templateFor,
    templatePageFiles,
    templateTitle,
    voicesOf,
    type ControlTemplate,
    type DevicePage,
    type ItemPage,
    type TemplateControl,
    type TemplateStore,
  } from '../../core';
  import { sha256 } from '../../web/codec';
  import { changes, keep, undoAction } from '../changes.svelte';
  import { allowed } from '../drivers/allowed';
  import { fileOf } from '../page-file';
  import { devices } from '../devices.svelte';
  import { dialogs } from '../dialogs.svelte';
  import { channelsSet } from '../drivers/channels';
  import { setups } from '../setups.svelte';
  import { bring, newTemplateFor, templates } from '../templates.svelte';
  import { pageHref } from '../route.svelte';
  import { now, session } from '../session.svelte';
  import { Section, Segmented } from '@yggi/cell-ui/ui';
  import TemplateTable from './TemplateTable.svelte';

  let { page, store }: { page: DevicePage; store: TemplateStore } = $props();

  const told = $derived(templates.of(page));
  /** The pages its driver brings among its templates (a Circuit Tracks' for an NTS-1). */
  const brought = $derived((driverFor(page)?.brings ?? []).filter((b) => b.name.startsWith('templates/')));
  const list = $derived(told?.templates ?? []);
  const live = $derived(!!told?.live);
  let chosen = $state(0);
  const t = $derived(list.find((x) => x.index === chosen) ?? list[0]);
  const at = $derived(told?.at);

  // the tracks its controls send on, each with the devices its cable leads to in the setup loaded, else in what is known now
  const tracks = $derived.by(() => {
    const graph = setups.graph(setups.around(page.name).setup);
    const voices = voicesOf(driverFor(page)?.remoteControl, channelsSet(page));
    return (store.trackParts ?? []).flatMap((id) => {
      const v = voices.find((x) => x.part === id);
      return v ? [{ id, label: v.label, channel: v.channel, to: cabledTo(graph, page.name, v.sentTo) }] : [];
    });
  });
  let trackAsked = $state('');
  const track = $derived(tracks.find((x) => x.id === trackAsked) ?? tracks[0]);
  const ends = $derived(track?.to ?? []);
  /** What a control is on the devices it reaches, by their names for it. */
  const plays = (c: TemplateControl): string | undefined => {
    if (c.kind !== 'cc' || c.number === undefined) return undefined;
    const cc = { channel: c.channel === 'track' ? track!.channel : c.channel, number: c.number };
    return ends
      .flatMap((d) => {
        const driver = driverFor(d);
        const as = driver ? landsAs(driver, channelsSet(d), cc).map(landsWords).join(', ') : '';
        return as ? [ends.length > 1 ? `${d.title}: ${as}` : as] : [];
      })
      .join(' · ');
  };

  /** The pages kept of this driver's templates. */
  const kept = $derived(session.pages.filter((p): p is ItemPage => isItem(p) && p.format === 'midi-template' && p.meta.driver === page.driver));
  const keptAs = (x: ControlTemplate) => (hashes[x.index] ? kept.find((p) => p.hash === hashes[x.index]) : undefined);
  /** Each template's bytes' hash, to find the page it was kept as. */
  let hashes = $state<Record<number, string>>({});
  $effect(() => {
    void Promise.all(list.map(async (x) => [x.index, x.bytes ? `sha256:${await sha256(x.bytes)}` : ''] as const)).then((h) => (hashes = Object.fromEntries(h)));
  });

  /** A template set up for another device from its named controls, on a page of its own. */
  async function setUp() {
    const names = await dialogs.pick({
      title: `Set up a ${store.label.replace(/s$/, '')} for a device`,
      body: `Its controls given that device's named controls in order, on its channel, kept as a page to edit. Nothing is sent to ${page.title}.`,
      fits: (p) => p.kind === 'device' && p.name !== page.name,
      confirm: 'Next',
    });
    const target = names?.[0] ? session.library?.pages.get(names[0]) : undefined;
    if (target?.kind === 'device') await newTemplateFor(page, target as DevicePage);
  }

  /** Its templates' bytes kept as its snapshot has them, before one is replaced. */
  const keepAll = async (device: DevicePage, bytes: Uint8Array) =>
    void (await devices.keep(
      device,
      {
        facts: [],
        held: [{ slot: store.slot, name: store.label, kind: 'data', format: 'syx', ext: 'syx', bytes }],
        placements: [{ slot: store.slot, name: store.label }],
        problems: [],
      },
      undefined,
      { part: true },
    ));

  /** A template kept as a page put on the device, in the place of one it holds. */
  async function put(from: ItemPage) {
    const one = store.label.replace(/s$/, '');
    const id = await dialogs.choose({
      title: `Which ${one} does “${from.title}” replace?`,
      choices: Array.from({ length: store.count }, (_, n) => ({
        id: String(n),
        label: `${n + 1}${list.find((x) => x.index === n)?.name ? ` · ${list.find((x) => x.index === n)!.name}` : ''}`,
      })),
      value: String(t?.index ?? 0),
      confirm: 'Next',
    });
    if (id === null) return;
    const n = Number(id);
    const yes = await allowed('destructive', {
      title: `Put “${from.title}” on ${page.title} as ${one} ${n + 1}?`,
      body: 'What it holds is read and kept in the library first.',
      confirm: 'Replace',
    });
    if (!yes) return;
    const { name } = page;
    const write = async (bytes: Uint8Array): Promise<Uint8Array | undefined> => {
      const device = devices.pages().find((p) => p.name === name);
      if (!device) throw new Error('it is no longer here');
      let was: Uint8Array | undefined;
      const why = await devices.withLink(device, async (link) => ({
        why: await store.write!(link, n, bytes, async (b) => {
          was = b;
          await keepAll(device, b);
        }),
      }));
      const problem = typeof why === 'string' ? why : why.why;
      if (problem) throw new Error(`${from.title} was not put on ${page.title}: ${problem}.`);
      return was;
    };
    const ok = await session.task(`Putting ${from.title} on ${page.title}…`, async () => {
      const was = await write(await fileOf(from));
      const before = was && store.decode(was).templates.find((x) => x.index === n)?.bytes;
      const made = changes.device(`${from.title} put on ${page.title} as ${one} ${n + 1}`, async () => {
        if (before) await write(before);
        await devices.sync(page);
      });
      session.offer = undoAction(() => made.id);
      return `${from.title} is ${one} ${n + 1} of ${page.title}.`;
    });
    if (ok) await devices.sync(page);
  }

  async function save(x: ControlTemplate) {
    const title = await dialogs.text({
      title: `Keep ${templateTitle(x, store.label)} as a page`,
      body: `A page of what each of its controls sends, its ${page.title} bytes beside it, under ${templateFolder(page.driver)}.`,
      label: 'Title',
      value: templateTitle(x, store.label),
      confirm: 'Keep',
    });
    if (title === null || !title.trim()) return;
    await session.task(`Keeping ${title}…`, async () => {
      const pages = [...(session.library?.pages.values() ?? [])];
      const made = await templatePageFiles(x, {
        title: freeTitle(title, templateFolder(page.driver), pages),
        driver: page.driver,
        device: page.name,
        taken: now(),
        sha256,
        tags: [page.driver],
        says: `${templateTitle(x, store.label)} of [[${page.name}]]'s ${store.label}, as read ${at ? at.slice(0, 16).replace('T', ' ') : ''}.`,
      });
      const same = made.hash ? pages.find((p) => isItem(p) && p.hash === made.hash) : undefined;
      if (same) return void (session.said = `${templateTitle(x, store.label)} is kept already, as ${same.title}: nothing was written.`);
      await keep({ say: `Kept ${templateTitle(x, store.label)} as ${made.name}.`, creates: [`${made.name}.md`], write: made.files });
    });
  }
</script>

<div class="templates">
  {#if !list.length}
    <p class="soft">
      No {store.label} read yet: they are read with every Read of {page.title}.
      {#if devices.foundFor(page)}<button type="button" onclick={() => devices.sync(page)} disabled={session.busy}>Read it</button>{/if}
    </p>
  {:else}
    <p class="soft small">
      {store.label} as {page.title}
      {live ? 'sent them this visit' : `was last read holding them${at ? `, ${at.slice(0, 16).replace('T', ' ')}` : ''}`}. Read as {store.source}.
    </p>
    <div class="pick" role="tablist" aria-label={store.label}>
      {#each list as x (x.index)}
        <button type="button" role="tab" aria-selected={x === t} onclick={() => (chosen = x.index)}>
          <span class="num">{x.index + 1}</span>
          {#if x.name}{x.name}{/if}
        </button>
      {/each}
    </div>
    {#if t}
      {@const as = keptAs(t)}
      <Section title={templateTitle(t, store.label)} count={t.controls.filter((c) => c.kind !== 'off').length} level={3}>
        {#if ends.length && track}
          <div class="track">
            {#if tracks.length > 1}
              <Segmented
                small
                label="The track they are sent on"
                value={track.id}
                onchange={(v) => (trackAsked = v)}
                options={tracks.map((x) => ({ value: x.id, label: x.label }))}
              />
            {/if}
            <span class="soft small">
              Cabled to {#each ends as d, i (d.name)}{i ? ', ' : ''}<a href={pageHref(d)}>{d.title}</a>{/each}, channel {track.channel}: what each is there, by its own names.
            </span>
          </div>
        {/if}
        <TemplateTable
          controls={t.controls}
          trackChannel={ends.length && track ? `channel ${track.channel}` : store.trackChannel}
          plays={ends.length ? plays : undefined}
          playsLabel={ends.length === 1 ? `Is, on ${ends[0]!.title}` : undefined}
        />
        <p class="acts">
          {#if as}
            Kept as <a href={pageHref(as)}>{as.title}</a>
          {:else}
            <button type="button" onclick={() => save(t)} disabled={session.busy}>Keep as a page…</button>
          {/if}
        </p>
      </Section>
    {/if}
    {#if told?.problems.length}<p class="warn small">{told.problems.join(' · ')}</p>{/if}
  {/if}
  <p class="acts"><button type="button" onclick={setUp} disabled={session.busy}>Set one up for a device…</button></p>
  {#if brought.length}
    <Section title="Brought by its driver" count={brought.length} level={3}>
      {#each brought as b (b.name)}
        {@const there = session.library?.pages.get(b.name)}
        <p class="line">
          {#if there}<a href={pageHref(there)}>{b.title}</a> <span class="soft small">in the library</span>{:else}<b>{b.title}</b>
            <button type="button" onclick={() => bring(b)} disabled={session.busy}>Add to the library</button>{/if}
        </p>
        <p class="soft small about">{b.about}</p>
      {/each}
    </Section>
  {/if}
  {#if kept.length}
    <Section title="Kept in the library" count={kept.length} level={3}>
      {#each kept as p (p.name)}
        {@const target = templateFor(p.meta)}
        <p class="line">
          <a href={pageHref(p)}>{p.title}</a>
          <span class="soft small">template {String(p.meta.template ?? '')}{target ? ` · for ${session.library?.pages.get(target)?.title ?? target}` : ''}</span>
          {#if store.write && p.attachment && devices.foundFor(page)}
            <button type="button" aria-label="Put {p.title} on {page.title}" onclick={() => put(p)} disabled={session.busy}>Put on it…</button>
          {/if}
        </p>
      {/each}
    </Section>
  {/if}
</div>

<style>
  .track {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
  }
  .templates {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    overflow: auto;
    min-height: 0;
  }
  .pick {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .pick button {
    display: inline-flex;
    gap: 0.4rem;
    align-items: baseline;
  }
  .pick button[aria-selected='true'] {
    border-color: var(--accent);
  }
  .about {
    margin: 0 0 0.6rem;
  }
  .acts {
    margin: 0.6rem 0 0;
  }
  .line {
    margin: 0.3rem 0;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.8rem;
  }
  .warn {
    color: var(--warn);
  }
</style>
