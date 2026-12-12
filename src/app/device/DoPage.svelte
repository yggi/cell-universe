<script lang="ts">
  // A device's Manage part (decisions 091 and 130), or any of 091's groups: what can be done with it, a card for each group by when it is safe (Control while
  // performing, Edit while preparing, Manage never in front of an audience), each thing in it with how it stands; a thing with a page of its own opens there, an
  // action runs from here. A group with nothing in it for this device is left out.
  import type { DevicePage } from '../../core';
  import { activitiesHere, DO_GROUPS, tierOfActivity, type Activity, type DoGroup } from '../contrib';
  import Act from '../../ui/Act.svelte';
  import Card from '../../ui/Card.svelte';
  import { ICONS } from '../icons';
  import { tierHref } from '../route.svelte';
  import { session } from '../session.svelte';

  /** `groups`: those drawn (Manage's alone on its part, decision 130). */
  let { page, groups: only = ['control', 'edit', 'manage'] }: { page: DevicePage; groups?: readonly DoGroup[] } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const activities = $derived(activitiesHere(subject));
  const groups = $derived(
    DO_GROUPS.filter((g) => only.includes(g.id))
      .map((g) => ({ ...g, items: activities.filter((a) => a.group === g.id) }))
      .filter((g) => g.items.length),
  );
  const run = (a: Activity) => (a.action!.run as (s: typeof subject) => unknown)(subject);
</script>

<div class="groups">
  {#each groups as g (g.id)}
    <Card title={g.label} note={g.hint} says={g.when}>
      {#each g.items as a (a.id)}
        <div class="item">
          {#if a.block}
            <Act label={a.label} glyph={a.icon && ICONS[a.icon]} href={tierHref(page, `${tierOfActivity(a)}/${a.id}`)} />
          {:else}
            <Act label={a.label} glyph={a.icon && ICONS[a.icon]} onclick={() => run(a)} disabled={session.busy && !a.action?.idle} />
          {/if}
          {#if a.brief}<span class="soft brief">{a.brief}</span>{/if}
        </div>
      {/each}
    </Card>
  {/each}
</div>

<style>
  .groups {
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
    align-content: start;
  }
  .item {
    display: grid;
    gap: 0.15rem;
  }
  .brief {
    font-size: 0.78rem;
    padding-left: 0.2rem;
  }
</style>
