<script lang="ts" module>
  export interface ChoiceOption<V extends string = string> {
    readonly value: V;
    readonly label: string;
    /** Shorter, for the button on a phone. */
    readonly short?: string;
    /** A word under its label in the menu. */
    readonly hint?: string;
  }
</script>

<script lang="ts" generics="V extends string">
  // One of a few, chosen from a small menu (cell-universe decision 093, staged for cell-ui's ui layer, decision 061):
  // the button says what is chosen in a word (its short word on a phone), the menu lists them all with a hint each, the
  // chosen ticked. A select's job, sized to the toolbar it sits in rather than to its longest option.
  import Glyph from './Glyph.svelte';
  import Popover from './Popover.svelte';

  import { stepIndex } from './keys';
  let {
    label,
    options,
    value = $bindable(),
    place = 'down',
    title,
  }: {
    /** What is chosen: the button's name and the menu's. */
    label: string;
    options: readonly ChoiceOption<V>[];
    value: V;
    place?: 'up' | 'down';
    title?: string;
  } = $props();

  let open = $state(false);
  const now = $derived(options.find((o) => o.value === value) ?? options[0]);
  function keys(e: KeyboardEvent) {
    const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    const to = stepIndex(e.key, items.indexOf(document.activeElement as HTMLElement), items.length, { axis: 'y' });
    if (to === undefined) return;
    e.preventDefault();
    items[to]?.focus();
  }
  function pick(v: V) {
    value = v;
    open = false;
  }
</script>

<Popover {label} bind:open {place} width="15rem" title={title ?? label} class="ghost cell-ui-choice">
  {#snippet button()}
    <span class="long">{now?.label}</span><span class="short">{now?.short ?? now?.label}</span><Glyph shape="chevron" size="0.9em" />
  {/snippet}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div class="menu" role="menu" aria-label={label} onkeydown={keys}>
    {#each options as o (o.value)}
      <button type="button" role="menuitemradio" aria-checked={o.value === value} onclick={() => pick(o.value)}>
        <span class="tick">
          {#if o.value === value}<Glyph shape="check" />{/if}
        </span>
        <span class="words">
          <span>{o.label}</span>{#if o.hint}<small>{o.hint}</small>{/if}
        </span>
      </button>
    {/each}
  </div>
</Popover>

<style>
  :global(.cell-ui-choice) {
    gap: 0.3rem;
    max-width: 11rem;
  }
  .long,
  .short {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .short {
    display: none;
  }
  .menu {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
  }
  .menu button {
    justify-content: flex-start;
    gap: 0.4rem;
    border-color: transparent;
    background: transparent;
    text-align: left;
    font-weight: 450;
  }
  .menu button:hover {
    background: var(--cell-ui-hover);
  }
  .menu button[aria-checked='true'] {
    color: var(--cell-ui-text);
    font-weight: 600;
  }
  .tick {
    width: 1.1em;
    flex: none;
    display: inline-flex;
  }
  .words {
    display: flex;
    flex-direction: column;
  }
  small {
    font-size: 0.72rem;
    color: var(--cell-ui-soft);
    font-weight: 400;
  }
  @media (max-width: 640px) {
    .long {
      display: none;
    }
    .short {
      display: inline;
    }
    :global(.cell-ui-choice) {
      max-width: 6.5rem;
    }
  }
</style>
