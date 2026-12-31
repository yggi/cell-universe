<script lang="ts">
  // A device's Manage › Device (decisions 147 and 167), never in front of an audience, every driver's alike: its
  // facts (decision 214), its driver
  // and what it runs (its firmware, decision 077), what it can do each with whether this browser lets it (its
  // capabilities, decision 149's layers), what else is done with it there (a Read into a snapshot, its MIDI log), and
  // its page deleted, asked first with what goes and what stays (decision 136). A device no driver knows is handed to one
  // from the devices' view. This computer's driver is the browser itself: what it offers is said too (decision 078); what
  // its engines bring is on Manage › Engines.
  import { driverFor, HOST_APIS, HOST_WORDS, isLearned, unmet, type DevicePage } from '../../core';
  import { devices } from '../devices.svelte';
  import { forgetLearned } from '../learned';
  import Firmware from '../blocks/Firmware.svelte';
  import { activitiesHere, type Activity } from '../contrib';
  import Icon from '../Icon.svelte';
  import DeviceFacts from './DeviceFacts.svelte';
  import { ICONS } from '../icons';
  import { askDelete } from '../pages.svelte';
  import { hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import { isKept } from '../host-page';
  import { readHost } from '../../web/local/host';
  import { Act, Dot, Section } from '@yggi/cell-ui/ui';

  let { page }: { page: DevicePage } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const driver = $derived(driverFor(page));
  const generic = $derived(!!driver?.generic);
  const actions = $derived(activitiesHere(subject).filter((a) => a.group === 'manage' && a.action));
  const run = (a: Activity) => (a.action!.run as (s: typeof subject) => unknown)(subject);
  const host = readHost();
  const capabilities = $derived(driver?.capabilities ?? []);
  /** Only a page the library keeps is deleted: this computer's, drawn by the app, is not (decision 150). */
  const kept = $derived(isKept(page));
  // read again when a driver is learned or forgotten
  const learnedHere = $derived(devices.learned >= 0 && isLearned(page.driver));
  const auto = $derived(devices.autoReads[page.name]);
  function forget() {
    forgetLearned(page.driver);
    devices.learned++;
  }
</script>

<div class="manage">
  <DeviceFacts {page} />
  <Section title="Its driver" level={3}>
    <p class="line">
      <b>{driver?.name ?? page.driver}</b><code class="soft">{page.driver}</code>{#if driver?.host}<span class="soft">
          {host.browser} · {host.platform}{host.touch ? ', touch' : ''}
        </span>{:else if driver?.maker}<span class="soft">{driver.maker}</span>{/if}
    </p>
    {#if generic}
      <p class="line soft">No driver knows it: it is spoken to as any MIDI device. <a href={hrefOf('devices')}>Hand it to a driver</a></p>
    {/if}
    <!-- its driver learned from the manifest it brought (decision 172): forgotten here, the package's again until it is read -->
    {#if learnedHere}
      <p class="line">
        <span class="what">Learned from the manifest it brought: its controls and face are its own build's, not the ones its driver keeps.</span>
        <button type="button" onclick={forget}>Forget it</button>
      </p>
    {/if}
    {#if driver?.read && !driver.host}
      <p class="line">
        <label>
          <input type="checkbox" checked={devices.readsOnConnect(page)} onchange={(e) => devices.setReadsOnConnect(page, e.currentTarget.checked)} /> Read it when it connects
        </label>
        {#if auto}<span class="soft">last {auto.at.slice(11, 16)}: {auto.problem ?? auto.said}</span>{/if}
      </p>
    {/if}
  </Section>
  {#if driver?.firmware}<Firmware {page} />{/if}
  {#if driver?.host}
    <Section title="What this browser offers" count={HOST_APIS.filter((a) => host.apis[a]).length} level={3}>
      {#each HOST_APIS as a (a)}
        <p class="line">
          <Dot tone={host.apis[a] ? 'on' : 'off'} /><b>{HOST_WORDS[a].label}</b><span class="soft what">{HOST_WORDS[a].for}</span><span>
            {host.apis[a] ? 'yes' : 'no'}
          </span>
        </p>
      {/each}
    </Section>
  {/if}
  <!-- a firmware's line says what each release lets the app do itself (decision 077) -->
  {#if capabilities.length && !driver?.firmware}
    <Section title="What it can do" count={capabilities.length} level={3}>
      {#each capabilities as c (c.what)}
        {@const lacks = unmet(c.needs, host)}
        <p class="line">
          <Dot tone={lacks.length ? 'look' : c.standing === 'done' ? 'on' : 'off'} /><span class="what">{c.what}</span>
          {#if lacks.length}<span class="soft">needs {lacks.join(', ')}</span>{:else if c.standing !== 'done'}<span class="soft">{c.standing}</span>{/if}
        </p>
      {/each}
    </Section>
  {/if}
  {#if actions.length}
    <Section title="Also" level={3}>
      <div class="acts">
        {#each actions as a (a.id)}
          <Act label={a.label} glyph={a.icon && ICONS[a.icon]} onclick={() => run(a)} disabled={session.busy && !a.action?.idle} title={a.brief} />
        {/each}
      </div>
    </Section>
  {/if}
  {#if kept}
    <section class="danger">
      <p class="line">
        <b>Delete its page</b><span class="soft">what goes and what stays listed first</span><span class="grow"></span>
        <button type="button" onclick={() => askDelete(page)}><Icon name="trash" size="0.9em" /> Delete…</button>
      </p>
    </section>
  {/if}
</div>

<style>
  .manage {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
  .line {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    margin: 0.3rem 0;
    flex-wrap: wrap;
  }
  .acts {
    display: grid;
    gap: 0.4rem;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
  }
  .grow {
    flex: 1;
  }
  .what {
    flex: 1 1 0;
    min-width: 12rem;
  }
  .danger {
    border: 1px solid color-mix(in oklab, var(--warn) 45%, var(--line));
    border-radius: 6px;
    padding: 0.3rem 0.8rem;
  }
  .soft {
    color: var(--soft);
  }
</style>
