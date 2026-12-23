<script lang="ts">
  // A kept template's page (`format: midi-template`): what each of its controls sends, read from its frontmatter, and,
  // where it names the device it is set up for (`for:`), what each plays there by that device's names. Edited here: each
  // control picked from that device's named controls or given a CC by hand, its channel and range set; saved into its
  // frontmatter with an Undo, the device's own bytes beside it written again so the two agree. Nothing is sent to a device.
  import {
    attachmentPath,
    channelsOf,
    controlsOn,
    driverOf,
    linkTo,
    pageHash,
    playedBy,
    templateControlsValue,
    templateFor,
    templateOfPage,
    templatePlays,
    withKey,
    type DevicePage,
    type ItemPage,
    type NamedControl,
    type TemplateControl,
  } from '../../core';
  import { sha256 } from '../../web/codec';
  import { change } from '../changes.svelte';
  import { dialogs } from '../dialogs.svelte';
  import { controlsOf } from '../midilog.svelte';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import TemplateTable from '../device/TemplateTable.svelte';
  import { drafts } from '../drafts.svelte';
  import { untrack } from 'svelte';

  let { page }: { page: ItemPage } = $props();
  const template = $derived(templateOfPage(page.meta));
  const store = $derived(typeof page.meta.driver === 'string' ? driverOf(page.meta.driver)?.templates : undefined);
  const forName = $derived(templateFor(page.meta));
  const forPage = $derived(forName ? (session.library?.pages.get(forName) as DevicePage | undefined) : undefined);
  /** The kind of device it plays where it names no device (a driver's own template): a device of that driver here, else the driver alone. */
  const plays = $derived(templatePlays(page.meta));
  const playsDriver = $derived(plays ? driverOf(plays) : undefined);
  const playsPage = $derived(!forPage && plays ? session.pages.find((p): p is DevicePage => p.kind === 'device' && (p as DevicePage).driver === plays) : undefined);
  /** What the device it is for is known to take, by name: its driver's controls and the person's, else its driver's on its default channels. */
  const known = $derived<readonly NamedControl[]>(
    forPage?.kind === 'device'
      ? controlsOf(forPage).all
      : playsPage
        ? controlsOf(playsPage).all
        : playsDriver
          ? controlsOn(playsDriver, playsDriver.remoteControl ? channelsOf(playsDriver.remoteControl) : {})
          : [],
  );
  const knownCcs = $derived(known.filter((c) => c.kind === 'cc' && c.number !== undefined));
  const playedName = (c: TemplateControl) => playedBy(c, known)?.name;

  let draft = $state<TemplateControl[] | null>(null);
  const edit = () => (draft = template ? template.controls.map((c) => ({ ...c })) : null);
  const set = (i: number, change: Partial<TemplateControl>) => {
    if (!draft) return;
    const next = { ...draft[i]!, ...change } as TemplateControl;
    draft = draft.map((c, j) => (j === i ? (next.kind === 'off' ? { control: next.control, kind: 'off', channel: next.channel, bottom: 0, top: 127 } : next) : c));
  };
  /** A named control of the device picked for a row: its CC on its channel, over the whole range. */
  const pick = (i: number, value: string) => {
    if (value === 'off') return set(i, { kind: 'off' });
    if (value === 'cc') return set(i, { kind: 'cc', number: draft?.[i]?.number ?? 0 });
    const c = knownCcs.find((k) => `${k.channel}:${k.number}` === value);
    if (c) set(i, { kind: 'cc', number: c.number!, channel: c.channel, bottom: 0, top: c.values?.length ? Math.min(127, c.values.length - 1) : 127 });
  };
  const pickedOf = (c: TemplateControl) => {
    if (c.kind === 'off') return 'off';
    const k = c.kind === 'cc' ? knownCcs.find((k) => k.number === c.number && (c.channel === 'track' || k.channel === c.channel)) : undefined;
    return k ? `${k.channel}:${k.number}` : 'cc';
  };
  const clamp = (v: number, hi = 127) => Math.max(0, Math.min(hi, Math.round(Number.isFinite(v) ? v : 0)));

  // its controls edited an open change of its page (decision 201): listed with every page's, kept or reverted from
  // there, held in this browser till then and taken up again as it opens
  $effect(() => {
    const at = `${page.name}#its controls`;
    const t = template;
    if (!t) return;
    untrack(() => {
      const held = draft ? undefined : drafts.held<TemplateControl[]>(at, JSON.stringify(t.controls));
      if (held) draft = held;
    });
  });
  $effect(() => {
    const at = `${page.name}#its controls`;
    const t = template;
    const p = page;
    const saved = t ? t.controls.map((c) => ({ ...c })) : [];
    const now = draft ? ($state.snapshot(draft) as TemplateControl[]) : undefined;
    const open = !!t && !!now && JSON.stringify(now) !== JSON.stringify(saved);
    drafts.hold(at, JSON.stringify(t?.controls ?? []), open ? now : undefined);
    if (!open) return void drafts.say(at, undefined);
    drafts.say(at, {
      page: p.name,
      title: p.title,
      kind: 'its controls',
      saved,
      now,
      label: (c) => `Its controls: ${c.path.join(' ')}`,
      set: (x) => (draft = (x as TemplateControl[]).map((c) => ({ ...c }))),
      write: (x) => save(x as TemplateControl[]),
    });
  });
  $effect(() => {
    const at = `${page.name}#its controls`;
    return () => drafts.close(at);
  });

  async function save(given?: readonly TemplateControl[]) {
    const controls = given ?? draft;
    if (!controls || !template) return;
    await change(`Saving ${page.title}…`, async () => {
      const md = await session.textOf(page.name);
      let r = withKey(md, 'controls', templateControlsValue(controls));
      const write: { path: string; data: string | Uint8Array }[] = [];
      // its bytes written again from what it now sends, so its file is what the page says
      if ('text' in r && store?.encode && page.attachment) {
        const bytes = store.encode({ index: template.index, name: page.title, controls: [...controls] });
        write.push({ path: attachmentPath(page.name, page.attachment), data: bytes });
        r = withKey(r.text, 'hash', await pageHash(sha256, bytes));
      }
      if ('problem' in r) throw new Error(`${page.title}: ${r.problem}`);
      return { say: `${page.title} saved.`, write: [{ path: `${page.name}.md`, data: r.text }, ...write] };
    });
    // (some of its changes kept from the open changes: the rest stay open)
    if (!given || JSON.stringify(given) === JSON.stringify(draft)) draft = null;
  }

  async function chooseFor() {
    const names = await dialogs.pick({
      title: `What ${page.title} plays`,
      body: 'The device its controls are set up for: each is shown by the name that device gives what it sends, and picked from its named controls.',
      fits: (p) => p.kind === 'device',
      confirm: 'Choose',
    });
    const name = names?.[0];
    if (!name || name === forName) return;
    await change(`Setting what ${page.title} plays…`, async () => {
      const r = withKey(await session.textOf(page.name), 'for', linkTo(name));
      if ('problem' in r) throw new Error(r.problem);
      return { say: `${page.title} plays ${session.library?.pages.get(name)?.title ?? name}.`, write: [{ path: `${page.name}.md`, data: r.text }] };
    });
  }
</script>

{#if template}
  <section class="template">
    <header>
      <h2 class="label">{store?.label.replace(/s$/, '') ?? 'Template'} {template.index + 1} · <span class="num">{template.controls.length}</span> controls</h2>
      <p class="for">
        {#if forPage}For <a href={pageHref(forPage)}>{forPage.title}</a>{:else if playsPage}Plays <a href={pageHref(playsPage)}>{playsPage.title}</a>{:else if playsDriver}Plays a {playsDriver.maker}
          {playsDriver.name}{:else if forName}For {forName} <span class="soft">(not in the library)</span>{:else}<span class="soft"> Set up for no device yet. </span>{/if}
        <button type="button" class="ghost" onclick={chooseFor} disabled={session.busy}>{forName ? 'Change…' : 'Choose a device…'}</button>
      </p>
      {#if !draft}<button type="button" onclick={edit} disabled={session.busy}>Edit</button>{/if}
    </header>

    {#if draft}
      <div class="wide">
        <table class="edit">
          <thead><tr><th>Control</th><th>Plays</th><th>CC</th><th>On</th><th>Bottom</th><th>Top</th><th>Centred</th></tr></thead>
          <tbody>
            {#each draft as c, i (c.control)}
              <tr class:off={c.kind === 'off'}>
                <td>{c.control}</td>
                <td>
                  <select aria-label="What {c.control} plays" value={pickedOf(c)} onchange={(e) => pick(i, e.currentTarget.value)}>
                    <option value="off">nothing</option>
                    <option value="cc">a CC by its number</option>
                    {#each knownCcs as k (`${k.channel}:${k.number}`)}<option value="{k.channel}:{k.number}">{k.name} · CH {k.channel} CC {k.number}</option>{/each}
                  </select>
                </td>
                <td>
                  {#if c.kind !== 'off'}<input
                      type="number"
                      min="0"
                      max={c.kind === 'cc' ? 127 : 16383}
                      aria-label="{c.control}'s number"
                      value={c.number ?? 0}
                      onchange={(e) => set(i, { number: clamp(e.currentTarget.valueAsNumber, c.kind === 'cc' ? 127 : 16383) })}
                    />{/if}
                </td>
                <td>
                  {#if c.kind !== 'off'}
                    <select
                      aria-label="{c.control}'s channel"
                      value={String(c.channel)}
                      onchange={(e) => set(i, { channel: e.currentTarget.value === 'track' ? 'track' : Number(e.currentTarget.value) })}
                    >
                      <option value="track">{store?.trackChannel ?? 'the track’s'}</option>
                      {#each Array.from({ length: 16 }, (_, n) => n + 1) as n (n)}<option value={String(n)}>channel {n}</option>{/each}
                    </select>
                  {/if}
                </td>
                <td>
                  {#if c.kind !== 'off'}<input
                      type="number"
                      min="0"
                      max="127"
                      aria-label="{c.control}'s bottom"
                      value={c.bottom}
                      onchange={(e) => set(i, { bottom: clamp(e.currentTarget.valueAsNumber) })}
                    />{/if}
                </td>
                <td>
                  {#if c.kind !== 'off'}<input
                      type="number"
                      min="0"
                      max="127"
                      aria-label="{c.control}'s top"
                      value={c.top}
                      onchange={(e) => set(i, { top: clamp(e.currentTarget.valueAsNumber) })}
                    />{/if}
                </td>
                <td>
                  {#if c.kind !== 'off'}<input
                      type="checkbox"
                      aria-label="{c.control} centred"
                      checked={!!c.bipolar}
                      onchange={(e) => set(i, { bipolar: e.currentTarget.checked })}
                    />{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="acts">
        <button type="button" class="primary" onclick={() => save()} disabled={session.busy}>Save</button>
        <button type="button" class="ghost" onclick={() => (draft = null)}>Cancel</button>
        <span class="soft small">Saved on this page and its {store ? `${store.label.replace(/s$/, '')} file` : 'file'}; nothing is sent to a device.</span>
      </p>
    {:else}
      <TemplateTable controls={template.controls} {...store ? { trackChannel: store.trackChannel } : {}} {...known.length ? { plays: playedName } : {}} />
    {/if}
  </section>
{/if}

<style>
  .template {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
  }
  header h2 {
    margin: 0;
  }
  .for {
    margin: 0;
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  table.edit {
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  table.edit th {
    text-align: left;
    font-weight: normal;
    color: var(--soft);
    font-size: 0.75rem;
  }
  table.edit td,
  table.edit th {
    padding: 0.25rem 0.5rem 0.25rem 0;
    border-bottom: 1px solid var(--line);
  }
  table.edit input[type='number'] {
    width: 4rem;
  }
  table.edit td:nth-child(4) select {
    max-width: 10rem;
  }
  table.edit select {
    max-width: 16rem;
  }
  table.edit td:first-child {
    white-space: nowrap;
  }
  .wide {
    overflow-x: auto;
    max-width: 100%;
  }
  tr.off td:first-child {
    color: var(--soft);
  }
  .acts {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    margin: 0;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
