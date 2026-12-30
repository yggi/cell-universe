<script lang="ts">
  // The setup a setup is a layer on (decision 168), chosen on its Overview: everything that one says, then its own over
  // it, as a driver is its layers over its hardware. Its rows from the base say so where they stand (`FromLayer`).
  import type { SetupPage } from '../../core';
  import { isKept } from '../host-page';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import PickList from '../PickList.svelte';
  import { pageChoice } from '../pick.svelte';

  let { page }: { page: SetupPage } = $props();
  const bases = $derived((void session.library, setups.bases(page)));
  const base = $derived((void session.library, setups.base(page)));
  const folded = $derived((void session.library, setups.folded(page)));
</script>

{#if isKept(page) && (bases.length || page.layers?.length)}
  <p class="base">
    <span class="as-label">
      <span class="soft">A layer on</span>
      <PickList
        scope="base"
        label="The setup {page.title} is a layer on"
        disabled={session.busy}
        value={base ?? ''}
        choices={[{ value: '', title: 'no other setup' }, ...bases.map((b) => pageChoice(b))]}
        onchoose={(v) => setups.setBase(page, v || undefined)}
      />
    </span>
    {#if folded.layers.length > 1}
      <span class="soft small">
        under it:
        {#each folded.layers.slice(0, -1) as l, i (l)}{@const p = session.library?.pages.get(l)}{i ? ', ' : ''}{#if p}<a href={pageHref(p)}>{p.title}</a>{:else}{l}{/if}{/each};
        what this page says stands over theirs
      </span>
    {/if}
    {#each folded.problems as p (p)}<span class="warn small" role="alert">{p}</span>{/each}
  </p>
{/if}

<style>
  .base {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    margin: 0;
  }
  .as-label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
