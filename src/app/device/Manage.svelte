<script lang="ts">
  // A device's Manage page (decisions 147, 167 and 215), never in front of an audience, every driver's alike, in cards: its
  // facts (decision 214), its jacks and its channels by name, laid over what its driver says (decision 212), its driver and
  // what it runs, the setups that hold it, what it can do each with whether this browser lets it (its
  // capabilities, decision 149's layers), what else is done with it there (a Read into a snapshot, its MIDI log), and
  // its page deleted, asked first with what goes and what stays (decision 136). A device no driver knows is handed to one
  // from the devices' view. Its firmware, its settings, its history and the rest have sub-pages of their own. This computer's driver is the browser itself: what it offers is said too (decision 078); what
  // its engines bring is on Manage › Engines.
  import { driverFor, firmwareKnown, HOST_APIS, HOST_WORDS, isLearned, unmet, type DevicePage } from '../../core';
  import { devices } from '../devices.svelte';
  import { forgetLearned } from '../learned';
  import { activitiesHere, type Activity } from '../contrib';
  import Icon from '../Icon.svelte';
  import Names from '../describe/Names.svelte';
  import Belongs from './Belongs.svelte';
  import DeviceFacts from './DeviceFacts.svelte';
  import { ICONS } from '../icons';
  import { askDelete } from '../pages.svelte';
  import { hrefOf, tierHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { isKept } from '../host-page';
  import { keepHostPage } from '../host-kept';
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
  const runs = $derived(driver ? firmwareKnown(driver, page, devices.live[page.name]?.state.firmware) : null);
  const auto = $derived(devices.autoReads[page.name]);
  function forget() {
    forgetLearned(page.driver);
    devices.learned++;
  }
</script>

<div class="manage">
  <DeviceFacts {page} />
  {#if driver?.host && !kept}
    <section class="keep" aria-label="Its page">
      <p class="line">
        <span class="what">Drawn by the app, kept nowhere: a page of its own holds notes, the roles you say and tags, shared by every machine the library is on.</span>
        <button type="button" onclick={keepHostPage} disabled={session.busy}>Keep a page</button>
      </p>
    </section>
  {/if}
  <div class="cards">
    {#if !driver?.host}<div class="card wide"><Names {page} keys={['parts', 'jacks']} /></div>{/if}
    <div class="card">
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
        {#if driver?.firmware}
          <p class="line">
            <span>Runs</span>
            {#if runs}<code>{runs.release}</code> <span class="soft">{runs.how}</span>{:else}<span class="soft">not known</span>{/if}
            <a href={tierHref(page, 'manage/firmware')}>Firmware</a>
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
    </div>
    <div class="card"><Belongs {page} /></div>
    {#if driver?.host}
      <div class="card">
        <Section title="What this browser offers" count={HOST_APIS.filter((a) => host.apis[a]).length} level={3}>
          {#each HOST_APIS as a (a)}
            <p class="line">
              <Dot tone={host.apis[a] ? 'on' : 'off'} /><b>{HOST_WORDS[a].label}</b><span class="soft what">{HOST_WORDS[a].for}</span><span>
                {host.apis[a] ? 'yes' : 'no'}
              </span>
            </p>
          {/each}
        </Section>
      </div>
    {/if}
    <!-- a firmware's line says what each release lets the app do itself (decision 077) -->
    {#if capabilities.length && !driver?.firmware}
      <div class="card">
        <Section title="What it can do" count={capabilities.length} level={3}>
          {#each capabilities as c (c.what)}
            {@const lacks = unmet(c.needs, host)}
            <p class="line">
              <Dot tone={lacks.length ? 'look' : c.standing === 'done' ? 'on' : 'off'} /><span class="what">{c.what}</span>
              {#if lacks.length}<span class="soft">needs {lacks.join(', ')}</span>{:else if c.standing !== 'done'}<span class="soft">{c.standing}</span>{/if}
            </p>
          {/each}
        </Section>
      </div>
    {/if}
    {#if actions.length}
      <div class="card">
        <Section title="Also" level={3}>
          <div class="acts">
            {#each actions as a (a.id)}
              <Act label={a.label} glyph={a.icon && ICONS[a.icon]} onclick={() => run(a)} disabled={session.busy && !a.action?.idle} title={a.brief} />
            {/each}
          </div>
        </Section>
      </div>
    {/if}
  </div>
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
  .keep {
    border: 1px dashed var(--line);
    border-radius: 6px;
    padding: 0.2rem 0.8rem;
  }
  .cards {
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
    align-items: start;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    min-width: 0;
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.7rem 0.9rem;
  }
  .card.wide {
    grid-column: 1 / -1;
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
