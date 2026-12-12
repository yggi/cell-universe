<script lang="ts">
  // A subject's body as its providers declare it (decision 037): every block that fits, in order, each given the subject
  // or what its declaration makes of it; in a card, only those shown compact. A page with sides (a device's, decisions 087
  // and 091) is drawn a part at a time: `side` null for the blocks that name none (its own page), a side for that side's,
  // `only` for one block alone (one thing done with it); `panels` draws each in a panel that scrolls within itself.
  import { blocksHere, type AnyBlock, type Side, type Subject } from './contrib';

  let {
    subject,
    compact = false,
    side = undefined,
    only = undefined,
    panels = false,
    ids = undefined,
    skip = [],
  }: {
    subject: Subject;
    compact?: boolean;
    side?: Side | null;
    only?: string;
    panels?: boolean;
    /** These blocks alone, in their order (a device's Edit › Samples, decision 147). */
    ids?: readonly string[];
    /** These left out (those Edit › General leaves to Samples). */
    skip?: readonly string[];
  } = $props();
  const all = $derived(blocksHere(subject, compact).filter((b) => !skip.includes(b.id)));
  const blocks = $derived(
    only !== undefined
      ? all.filter((b) => b.id === only)
      : ids
        ? all.filter((b) => ids.includes(b.id))
        : side === null
          ? all.filter((b) => !b.side)
          : side
            ? all.filter((b) => b.side === side)
            : all,
  );
  const propsOf = (b: AnyBlock) => (b.props ? (b.props as (s: Subject, c: boolean) => Record<string, unknown>)(subject, compact) : { subject, compact });
  const textOf = (b: AnyBlock) => (typeof b.text === 'function' ? (b.text as (s: Subject) => string)(subject) : b.text);
</script>

{#snippet one(b: AnyBlock)}
  {#if b.component}
    {@const C = b.component}
    <C {...propsOf(b)} />
  {:else if b.text}
    <p class="soft">{textOf(b)}</p>
  {/if}
{/snippet}

{#if panels}
  <!-- a line of text stands above the panels, each drawn block a panel of its own -->
  {#each blocks.filter((b) => !b.component) as b (b.id)}{@render one(b)}{/each}
  {@const drawn = blocks.filter((b) => !!b.component)}
  <div class="panels" class:single={drawn.length === 1}>
    {#each drawn as b (b.id)}<div class="panel">{@render one(b)}</div>{/each}
  </div>
{:else}
  {#each blocks as b (b.id)}{@render one(b)}{/each}
{/if}

<style>
  p {
    margin: 0;
  }
  .panels {
    flex: 1;
    min-height: 0;
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    grid-auto-rows: minmax(0, 1fr);
  }
  .panels.single {
    grid-template-columns: 1fr;
  }
  .panel {
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
</style>
