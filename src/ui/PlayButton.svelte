<script lang="ts">
  // Play and Stop as one button (decision 107): Play while nothing plays, Stop while it does, pressed meanwhile;
  // `kind="record"` for Record and Stop recording. `busy` while it gets ready. The words are props.
  import Glyph from './Glyph.svelte';

  let {
    playing,
    busy = false,
    disabled = false,
    kind = 'play',
    primary = false,
    iconOnly = false,
    label,
    stopLabel = 'Stop',
    title,
    onplay,
    onstop,
  }: {
    playing: boolean;
    busy?: boolean;
    disabled?: boolean;
    kind?: 'play' | 'record';
    primary?: boolean;
    /** The glyph alone, its word the accessible name. */
    iconOnly?: boolean;
    label?: string;
    stopLabel?: string;
    title?: string | undefined;
    onplay: () => void;
    onstop: () => void;
  } = $props();
  const word = $derived(playing ? stopLabel : (label ?? (kind === 'record' ? 'Record' : 'Play')));
</script>

<button
  type="button"
  class="cell-ui-play {kind}"
  class:primary
  class:icon={iconOnly}
  aria-pressed={playing}
  aria-busy={busy || undefined}
  aria-label={iconOnly ? word : undefined}
  {title}
  {disabled}
  onclick={() => (playing ? onstop() : onplay())}
>
  {#if !busy}<Glyph shape={playing ? 'stop' : kind} size="0.85em" />{/if}{#if !iconOnly}{word}{/if}
</button>

<style>
  .icon {
    min-width: var(--cell-ui-ctl);
    padding: 0;
  }
  .record:not([aria-pressed='true']) :global(svg) {
    color: var(--cell-ui-danger);
  }
  .record[aria-pressed='true'] {
    border-color: var(--cell-ui-danger);
    background: var(--cell-ui-danger);
    color: var(--cell-ui-field);
  }
</style>
