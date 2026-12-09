<script lang="ts">
  // One thing to do, a row of its own (cell-universe decisions 130 and 135): a link where it opens a page (a chevron at
  // its end) or a button where it runs, its glyph, its name cut to its room, and a word in small capitals at its end (when
  // it is safe, its group). A card's quick actions and a list of what is done with a thing are rows of these.
  import Glyph from './Glyph.svelte';

  let {
    label,
    glyph,
    tag,
    href,
    onclick,
    disabled = false,
    title,
    class: cls = '',
  }: {
    label: string;
    /** A glyph's name in the ui layer or an app's own path data. */
    glyph?: string | undefined;
    /** A word at its end, in small capitals. */
    tag?: string | undefined;
    /** Where it opens; without it, a button that runs `onclick`. */
    href?: string | undefined;
    onclick?: (() => unknown) | undefined;
    disabled?: boolean;
    title?: string | undefined;
    class?: string;
  } = $props();
</script>

{#snippet inner()}
  {#if glyph}<Glyph shape={glyph} size="0.95em" />{/if}<span class="t">{label}</span>{#if tag}<span class="tag">{tag}</span>{/if}{#if href}<span class="go" aria-hidden="true">
      ›
    </span>{/if}
{/snippet}

{#if href}
  <a class="cell-ui-act {cls}" {href} {title}>{@render inner()}</a>
{:else}
  <button type="button" class="cell-ui-act {cls}" {title} {disabled} onclick={() => onclick?.()}>{@render inner()}</button>
{/if}

<style>
  .cell-ui-act {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    width: 100%;
    min-height: 36px;
    padding: 0 0.6rem;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    color: var(--cell-ui-text);
    text-decoration: none;
    background: none;
    font-size: 0.85rem;
    min-width: 0;
  }
  a.cell-ui-act:hover,
  button.cell-ui-act:hover:not(:disabled) {
    border-color: var(--cell-ui-accent);
  }
  .t {
    flex: 1;
    min-width: 0;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tag {
    font: 0.6rem var(--cell-ui-mono);
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--cell-ui-faint);
  }
  .go {
    color: var(--cell-ui-soft);
  }
  @media (pointer: coarse) {
    .cell-ui-act {
      min-height: 44px;
    }
  }
</style>
