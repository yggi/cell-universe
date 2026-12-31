<script lang="ts">
  // A device's Edit › Controls (decisions 215 and 217): what is mapped first, a setup's controls (decision 129), this device's
  // turning an instrument's knob or another's turning one of its voices'. Then its controls by name: what the person heard
  // and named in the MIDI log (decision 027), with its driver's documented controls folded under them. Configurable on it:
  // its templates (a Circuit Tracks' MIDI templates, a controller's custom modes), what each control sends. Each shown by
  // its name where one is known, its address after.
  import { addressText, driverFor, numbersText, sameTemplates, sendsText, templateTitle, type DevicePage, type SetupPage } from '../../core';
  import Names from '../describe/Names.svelte';
  import DeviceControls from '../DeviceControls.svelte';
  import { controlNamed, namesOf } from '../names.svelte';
  import { pageHref, tierHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import { controllers, newTemplateFor, templates, templatesFor } from '../templates.svelte';
  import { Dot, Section } from '@yggi/cell-ui/ui';

  let { page }: { page: DevicePage } = $props();
  const store = $derived(driverFor(page)?.templates);
  const read = $derived(templates.of(page));
  const setUpFor = $derived(templatesFor(page));
  /** How many CCs it is known to take by name, which a template set up for it gives its controls. */
  const known = $derived(namesOf(page).all.filter((c) => c.kind === 'cc').length);
  const named = $derived(namesOf(page).all.length);
  const loaded = $derived(setups.loaded);
  const titleOf = (name: string) => session.library?.pages.get(name)?.title ?? name;
  /** Every setup's controls that start or end on it, the loaded setup's first. */
  const routed = $derived(
    [...(session.library?.pages.values() ?? [])]
      .filter((p): p is SetupPage => p.kind === 'setup')
      .sort((a, b) => Number(b.name === loaded) - Number(a.name === loaded) || a.title.localeCompare(b.title))
      .flatMap((s) => (s.controls ?? []).filter((c) => c.from === page.name || c.to === page.name).map((c) => ({ setup: s, c }))),
  );
  /** A control by the name its sending device gives it, else its address. */
  const sent = (from: string, channel: number, cc: number) => {
    const there = session.library?.pages.get(from);
    const known = there?.kind === 'device' ? controlNamed(there as DevicePage, { channel, kind: 'cc', number: cc }) : undefined;
    return { name: known?.name, address: addressText({ channel, kind: 'cc', number: cc }) };
  };
</script>

<div class="controls-page">
  <Section title="Mapped here" count={routed.length} level={3}>
    {#each routed as r, i (i)}
      {@const s = sent(r.c.from, r.c.channel, r.c.cc)}
      <p class="line">
        <Dot tone={r.setup.name === loaded ? 'live' : 'off'} />
        {#if r.c.from !== page.name}<span>{titleOf(r.c.from)}’s</span>{/if}
        {#if s.name}<b>{s.name}</b> <span class="mono soft small">{s.address}</span>{:else}<span class="mono">{s.address}</span>{/if}
        <span class="soft">→</span>
        <span>{r.c.to === page.name ? 'its' : titleOf(r.c.to)}{r.c.voice ? ` ${r.c.voice}` : ''} · {r.c.knob}</span>
        <a class="small" href={pageHref(r.setup)}>{r.setup.title}</a>
      </p>
    {:else}
      <p class="soft small">No setup binds its controls to a knob, or a control to its knobs. Learn one on an instrument’s knob while a setup is loaded (decision 129).</p>
    {/each}
  </Section>

  {#if !driverFor(page)?.host}<Names {page} keys={['controls']} />{/if}
  <!-- what each learned one does, and its driver's own -->
  {#if named || driverFor(page)?.host}
    <Section title="What turning each does" level={3}>
      <DeviceControls {page} />
    </Section>
  {/if}

  {#if store || setUpFor.length || controllers().some((c) => c.name !== page.name)}<Section
      title="Configurable on it"
      count={store ? (read?.templates.length ?? 0) : setUpFor.length}
      level={3}
    >
      {#if !store}
        <!-- a device with no templates of its own: the controllers' templates set up to play it -->
        {#each setUpFor as p (p.name)}
          <p class="line"><a href={pageHref(p)}>{p.title}</a> <span class="soft small">set up to play it{p.meta.template ? `, template ${String(p.meta.template)}` : ''}</span></p>
        {:else}
          <p class="soft small">{driverFor(page)?.name ?? 'Its driver'} keeps no templates of its own, and no controller's is set up to play it.</p>
        {/each}
        {#each controllers().filter((c) => c.name !== page.name) as c (c.name)}
          <p class="line">
            <button type="button" onclick={() => newTemplateFor(c, page)} disabled={session.busy}>Set one up on {c.title}…</button>
            <span class="soft small">from its {known} named controls</span>
          </p>
        {/each}
      {:else if !read?.templates.length}
        <p class="soft small">Its {store.label} aren’t read yet: <a href={tierHref(page, 'edit/controls/templates')}>{store.label}</a>.</p>
      {:else}
        {#each sameTemplates(read.templates) as g (g.templates[0]!.index)}
          <p class="line">
            <a href={tierHref(page, 'edit/controls/templates')}>
              {g.templates.length === 1 ? templateTitle(g.templates[0]!, store.label) : `${store.label} ${numbersText(g.templates.map((t) => t.index + 1))}`}
            </a>
            {#if g.templates.length > 1 && g.templates.some((t) => t.name)}<span class="small">
                {g.templates
                  .map((t) => t.name)
                  .filter(Boolean)
                  .join(', ')}
              </span>{/if}
            <span class="soft small">
              {g.controls
                .filter((c) => c.kind !== 'off')
                .map((c) => `${c.control} ${sendsText(c)}`)
                .join(' · ')}
            </span>
          </p>
        {/each}
        <p class="soft small">What each sends is named in the MIDI log as its template’s, where neither its driver nor you name it.</p>
      {/if}
    </Section>{/if}
</div>

<style>
  .controls-page {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
  .line {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    flex-wrap: wrap;
    margin: 0.3rem 0;
  }
  .mono {
    font-family: var(--mono);
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
