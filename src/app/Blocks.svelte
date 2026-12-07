<script module lang="ts">
  import { SvelteMap } from 'svelte/reactivity';
  import type { Side } from './contrib';
  /** The side last chosen on each page, this visit. */
  const chosen = new SvelteMap<string, Side>();
</script>

<script lang="ts">
  // A subject's body as its providers declare it (decision 037): every block that fits, in order, each given the subject
  // or what its declaration makes of it; in a card, only those shown compact. Where blocks name a side (a device's,
  // decision 087), those that name none stand first and the sides follow as tabs, one shown at a time: what is on it,
  // what is for it, what is done with it, the last by default while it is there to be done with.
  import { blocksHere, type AnyBlock, type Subject } from './contrib';

  let { subject, compact = false, live = false }: { subject: Subject; compact?: boolean; live?: boolean } = $props();
  const blocks = $derived(blocksHere(subject, compact));
  const propsOf = (b: AnyBlock) => (b.props ? (b.props as (s: Subject, c: boolean) => Record<string, unknown>)(subject, compact) : { subject, compact });
  const textOf = (b: AnyBlock) => (typeof b.text === 'function' ? (b.text as (s: Subject) => string)(subject) : b.text);

  const SIDES: readonly { side: Side; label: string }[] = [
    { side: 'on', label: 'On it' },
    { side: 'for', label: 'For it' },
    { side: 'do', label: 'Do' },
  ];
  const key = $derived(subject.type === 'page' ? subject.page.name : '');
  const sided = $derived(compact ? [] : SIDES.filter((s) => blocks.some((b) => b.side === s.side)));
  const side = $derived.by((): Side | undefined => {
    if (!sided.length) return undefined;
    const was = chosen.get(key);
    if (was && sided.some((s) => s.side === was)) return was;
    return (live && sided.find((s) => s.side === 'do')?.side) || sided[0]!.side;
  });
  const shown = $derived(sided.length ? blocks.filter((b) => !b.side || b.side === side) : blocks);
</script>

{#snippet each(list: readonly AnyBlock[])}
  {#each list as b (b.id)}
    {#if b.component}
      {@const C = b.component}
      <C {...propsOf(b)} />
    {:else if b.text}
      <p class="soft">{textOf(b)}</p>
    {/if}
  {/each}
{/snippet}

{#if sided.length}
  {@render each(shown.filter((b) => !b.side))}
  <div class="sides" role="tablist" aria-label="Sides">
    {#each sided as s (s.side)}
      <button role="tab" aria-selected={side === s.side} onclick={() => chosen.set(key, s.side)}>{s.label}</button>
    {/each}
  </div>
  {@render each(shown.filter((b) => !!b.side))}
{:else}
  {@render each(blocks)}
{/if}

<style>
  p {
    margin: 0;
  }
  .sides {
    display: flex;
    gap: 0.3rem;
    border-bottom: 1px solid var(--line);
    padding-bottom: 0.4rem;
  }
  .sides button {
    min-height: 32px;
    font-size: 0.85rem;
  }
  .sides button[aria-selected='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
</style>
