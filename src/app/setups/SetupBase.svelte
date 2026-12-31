<script lang="ts">
  // The setup a setup is a layer on (decision 168), chosen on its Overview: everything that one says, then its own over
  // it, as a driver is its layers over its hardware. Its rows from the base say so where they stand (`FromLayer`).
  import type { SetupPage } from '../../core';
  import { isKept } from '../host-page';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import PickList from '../PickList.svelte';
  import { listPick, pageChoice } from '../pick.svelte';
  import { PickButton } from '../../ui/pick';
  import Icon from '../Icon.svelte';

  let { page }: { page: SetupPage } = $props();
  const bases = $derived((void session.library, setups.bases(page)));
  const base = $derived((void session.library, setups.base(page)));
  // (what is laid over that setup besides, decision 210: a preset, a layer's values, a play to arm)
  const pageOf = (n: string) => session.library?.pages.get(n);
  const over = $derived((page.layers ?? []).filter((l) => l !== base));
  const overs = $derived((void session.library, setups.overs(page)));
  const layPick = $derived(
    listPick(
      'layer',
      'What to lay over it',
      overs.map((p) => pageChoice(p)),
    ),
  );
  const lay = (name: string) => void setups.setLayers(page, [...(page.layers ?? []), name], `${pageOf(name)?.title ?? name} is a layer of ${page.title} now.`);
  const take = (name: string) =>
    void setups.setLayers(
      page,
      (page.layers ?? []).filter((l) => l !== name),
      `${pageOf(name)?.title ?? name} is no layer of ${page.title} now.`,
    );
  const folded = $derived((void session.library, setups.folded(page)));
</script>

{#if isKept(page) && (bases.length || page.layers?.length || overs.length)}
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
    {#if session.layered}
      <span class="as-label" role="group" aria-label="Laid over it">
        {#each over as l (l)}
          {@const p = pageOf(l)}
          <span class="chip">
            {#if p}<a href={pageHref(p)}>{p.title}</a>{:else}{l}{/if}<button
              type="button"
              class="ghost"
              disabled={session.busy}
              aria-label="Take {p?.title ?? l} away"
              title="No layer of this setup any more; its page stays"
              onclick={() => take(l)}
            >
              <Icon name="close" size="0.7em" />
            </button>
          </span>
        {/each}
        {#if overs.length}
          <PickButton
            chosen="+ a layer"
            label="Lay over it"
            class="ghost"
            disabled={session.busy}
            scope={layPick.scope}
            search={layPick.search}
            onpick={(r) => lay(layPick.valueOf(r))}
          />
        {/if}
      </span>
    {/if}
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
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
