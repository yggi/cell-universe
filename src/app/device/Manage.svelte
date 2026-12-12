<script lang="ts">
  // A device's Manage › Device (decision 147), never in front of an audience: its driver and what it runs (its firmware,
  // decision 077), what else is done with it there (a Read into a snapshot, its MIDI log), and its page deleted, asked
  // first with what goes and what stays (decision 136). A device no driver knows is handed to one from the devices' view.
  import { driverOf, type DevicePage } from '../../core';
  import Firmware from '../blocks/Firmware.svelte';
  import { isHostPage } from '../host-page';
  import HostDevice from './HostDevice.svelte';
  import { activitiesHere, type Activity } from '../contrib';
  import Icon from '../Icon.svelte';
  import { ICONS } from '../icons';
  import { askDelete } from '../pages.svelte';
  import { hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import Act from '../../ui/Act.svelte';
  import Section from '../../ui/Section.svelte';

  let { page }: { page: DevicePage } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const driver = $derived(driverOf(page.driver));
  const generic = $derived(!!driver?.generic);
  const actions = $derived(activitiesHere(subject).filter((a) => a.group === 'manage' && a.action));
  const run = (a: Activity) => (a.action!.run as (s: typeof subject) => unknown)(subject);
</script>

{#if isHostPage(page)}
  <HostDevice />
{:else}
  <div class="manage">
    <Section title="Its driver" level={3}>
      <p class="line">
        <b>{driver?.name ?? page.driver}</b><code class="soft">{page.driver}</code>{#if driver?.maker}<span class="soft">{driver.maker}</span>{/if}
      </p>
      {#if generic}
        <p class="line soft">No driver knows it: it is spoken to as any MIDI device. <a href={hrefOf('devices')}>Hand it to a driver</a></p>
      {/if}
    </Section>
    {#if driver?.firmware}<Firmware {page} />{/if}
    {#if actions.length}
      <Section title="Also" level={3}>
        <div class="acts">
          {#each actions as a (a.id)}
            <Act label={a.label} glyph={a.icon && ICONS[a.icon]} onclick={() => run(a)} disabled={session.busy && !a.action?.idle} title={a.brief} />
          {/each}
        </div>
      </Section>
    {/if}
    <section class="danger">
      <p class="line">
        <b>Delete its page</b><span class="soft">what goes and what stays listed first</span><span class="grow"></span>
        <button type="button" onclick={() => askDelete(page)}><Icon name="trash" size="0.9em" /> Delete…</button>
      </p>
    </section>
  </div>
{/if}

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
  .danger {
    border: 1px solid color-mix(in oklab, var(--warn) 45%, var(--line));
    border-radius: 6px;
    padding: 0.3rem 0.8rem;
  }
  .soft {
    color: var(--soft);
  }
</style>
