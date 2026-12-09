<script lang="ts">
  // A device's Control part (decision 130): its tools, a tab each and an address each (`~control/<id>`), the face first
  // where its driver draws one, the roles each serves beside the tabs; what is run rather than opened (Play through it,
  // Record from it, a new patch) as buttons at the tabs' end. Decision 091's Control and Edit groups together: an Edit
  // tool says so, being preparation, careful while performing.
  import { ROLE_WORDS, type DevicePage } from '../../core';
  import Chip from '../../ui/Chip.svelte';
  import TabList from '../../ui/TabList.svelte';
  import Blocks from '../Blocks.svelte';
  import { activitiesHere, partOfActivity, type Activity } from '../contrib';
  import Icon from '../Icon.svelte';
  import { partHref } from '../route.svelte';
  import { session } from '../session.svelte';

  let { page, tool }: { page: DevicePage; tool?: string | undefined } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const here = $derived(activitiesHere(subject).filter((a) => partOfActivity(a) === 'control'));
  const tools = $derived(here.filter((a) => a.block));
  const actions = $derived(here.filter((a) => !a.block));
  const chosen = $derived(tools.find((t) => t.id === tool) ?? tools[0]);
  let value = $state('');
  $effect.pre(() => {
    value = chosen?.id ?? '';
  });
  const run = (a: Activity) => (a.action!.run as (s: typeof subject) => unknown)(subject);
</script>

<div class="control">
  {#if tools.length}
    <TabList tabs={tools.map((t) => ({ id: t.id, label: t.label }))} bind:value label="Its tools" onselect={(id) => (location.hash = partHref(page, `control/${id}`).slice(1))}>
      {#snippet after()}
        <span class="end">
          {#if chosen?.group === 'edit'}<span class="soft careful" title="Preparation: careful while performing">edit</span>{/if}
          {#each chosen?.roles ?? [] as r (r)}<Chip title={ROLE_WORDS[r].says}>{ROLE_WORDS[r].label}</Chip>{/each}
          {#each actions as a (a.id)}
            <button type="button" class="small" title={a.brief} onclick={() => run(a)} disabled={session.busy && !a.action?.idle}>
              {#if a.icon}<Icon name={a.icon} size="0.9em" />{/if}{a.label}
            </button>
          {/each}
        </span>
      {/snippet}
    </TabList>
    {#if chosen}
      {#key chosen.id}<Blocks subject={{ type: 'page', page }} only={chosen.id} panels />{/key}
    {/if}
  {:else}
    <div class="actions">
      {#each actions as a (a.id)}
        <button type="button" title={a.brief} onclick={() => run(a)} disabled={session.busy && !a.action?.idle}>
          {#if a.icon}<Icon name={a.icon} size="0.9em" />{/if}{a.label}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .control {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    flex: 1;
    min-height: 0;
  }
  .end {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
    margin-left: auto;
  }
  .careful {
    font: 0.68rem var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--look);
  }
  button {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
