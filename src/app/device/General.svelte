<script lang="ts">
  // A device's Edit › General (decision 147): how it relates to setups (the one the app runs on first, then the others
  // that hold it), how it was last probed and checked, then what is on it and for it (decision 087's sides, folded in
  // here from their own parts): what it holds, its documents, presets and the pages made for it. What grows with the device
  // stands on a sub-page of its own (`generalSkips`): a sampler's samples and drums on Samples, a synth's patches on its
  // patch editor, its history on Manage › History.
  import { hostWords, isDevicePreset, LOCAL_DRIVER, snapshotsOf, writePage, type DevicePage, type SetupPage } from '../../core';
  import Blocks from '../Blocks.svelte';
  import { deviceProbe } from '../device-probe.svelte';
  import { devices } from '../devices.svelte';
  import { hrefOf, pageHref, tierHref } from '../route.svelte';
  import { HOST_PAGE_PATH, isHostDevice, isKept } from '../host-page';
  import { keep } from '../changes.svelte';
  import { now, session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import { Section, Dot } from '@yggi/cell-ui/ui';
  import { activitiesHere, addressOf } from '../contrib';
  import { generalSkips, hasSamplesPage } from './tiers';

  let { page }: { page: DevicePage } = $props();
  const host = $derived(isHostDevice(page));
  const subject = $derived({ type: 'page' as const, page });
  const loaded = $derived(setups.loaded);
  const holding = $derived(
    [...(session.library?.pages.values() ?? [])]
      .filter((p): p is SetupPage => p.kind === 'setup' && (host || (p as SetupPage).devices.includes(page.name)))
      .sort((a, b) => Number(b.name === loaded) - Number(a.name === loaded) || a.title.localeCompare(b.title)),
  );
  const presets = $derived([...(session.library?.pages.values() ?? [])].filter((p) => isDevicePreset(p, page.driver, (n) => session.library?.pages.get(n))).length);
  const kept = $derived(deviceProbe.kept(page));
  const skip = $derived(generalSkips(page));
  /** The sub-pages what it holds stands on, each a link: its samples, its patches (its driver's editor), its history. */
  const elsewhere = $derived.by(() => {
    const here = activitiesHere(subject);
    const link = (id: string, label: string, note: string) => {
      const a = here.find((x) => x.id === id || x.tool === id);
      return a?.block ? [{ href: tierHref(page, addressOf(subject, a)), label, note }] : [];
    };
    const held = devicesHeld();
    const spans = snapshotsOf(page.name, session.pages).length;
    return [
      ...(hasSamplesPage(page) ? link('samples', 'Samples', held ? `${held} slots as last read` : 'not read yet') : []),
      ...link('patch-editor', 'Patches', 'its synths, what each plays, and the editor'),
      ...link('history', 'History', spans ? `${spans} ${spans === 1 ? 'snapshot' : 'snapshots'}` : 'nothing kept yet'),
    ];
  });
  const devicesHeld = () => devices.holdingOf(page)?.placements.length ?? 0;
  /** This computer's page kept in the library (decision 167): a page of driver `local`, its notes, roles said and tags shared by every machine. */
  async function keepHostPage() {
    await keep({
      say: 'Kept a page for this computer: its notes, roles and tags, shared by every machine the library is on.',
      write: [
        {
          path: HOST_PAGE_PATH,
          data: writePage({
            frontmatter: { kind: 'device', title: hostWords(), tags: [LOCAL_DRIVER.id], added: now(), driver: LOCAL_DRIVER.id },
            body: 'The computer the app runs on, whichever it is: what is written here is shared by every machine the library is on.\n',
          }),
        },
      ],
    });
  }
</script>

<div class="general">
  {#if host && !isKept(page)}
    <section class="keep" aria-label="Its page">
      <p class="line">
        <span>Drawn by the app, kept nowhere: a page of its own holds notes, the roles you say and tags, shared by every machine the library is on.</span>
        <button type="button" onclick={keepHostPage} disabled={session.busy}>Keep a page</button>
      </p>
    </section>
  {/if}
  <div class="row">
    <Section title="Setups" count={holding.length} level={3}>
      {#each holding as s (s.name)}
        <p class="line">
          <Dot tone={s.name === loaded ? 'live' : 'off'} /><a href={pageHref(s)}>{s.title}</a>
          <span class="soft">{s.name === loaded ? 'the app runs on it' : `${s.devices.length} devices`} · {setups.cablesSay(s.routes)}</span>
        </p>
      {:else}
        <p class="soft">In no setup yet. <a href={hrefOf('setups')}>Setups</a></p>
      {/each}
    </Section>
    {#if host}
      <Section title="Checks" level={3}>
        <p class="line"><a href={hrefOf('checks')}>What this computer hears</a> <span class="soft">its outputs and inputs, checked</span></p>
      </Section>
    {:else}
      <Section title="Checks" level={3}>
        <p class="line">
          <Dot tone={kept ? 'ok' : 'off'} />
          {#if kept}Probed {kept.at.slice(0, 16).replace('T', ' ')}{:else}Not probed yet{/if}
          <a href={tierHref(page, 'manage/probe')}>Probe</a>
          <a href={hrefOf('checks')}>Checks</a>
        </p>
        {#if presets}<p class="line soft">{presets} {presets === 1 ? 'preset' : 'presets'} of its knobs kept (below, For it).</p>{/if}
      </Section>
    {/if}
  </div>
  {#if !host && elsewhere.length}
    <Section title="What it holds" level={3}>
      {#each elsewhere as e (e.href)}
        <p class="line"><a href={e.href}>{e.label}</a> <span class="soft">{e.note}</span></p>
      {/each}
    </Section>
  {/if}
  <!-- this computer holds the library itself: nothing is kept on it or for it as for a device -->
  {#if !host}
    <Blocks {subject} side="on" {skip} panels />
    <Blocks {subject} side="for" {skip} panels />
  {/if}
</div>

<style>
  .keep {
    border: 1px dashed var(--line);
    border-radius: 6px;
    padding: 0.2rem 0.8rem;
  }
  .general {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
  .row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
    gap: 1rem 1.4rem;
  }
  .line {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    margin: 0.3rem 0;
    flex-wrap: wrap;
  }
  .soft {
    color: var(--soft);
  }
</style>
