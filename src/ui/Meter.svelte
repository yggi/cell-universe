<script lang="ts">
  // A bar filled to a share (decision 107): storage used, a pack's sample time, a CC's value, a batch's progress. Its
  // tone says how it stands (amber to look, red when over), `text` what it reads, drawn over the bar; `progress` makes
  // it a progressbar (a task under way), a meter otherwise.
  let {
    value,
    label,
    text,
    tone,
    progress = false,
    thin = false,
  }: {
    /** 0 to 1; over 1 draws full and red. */
    value: number;
    label: string;
    text?: string | undefined;
    tone?: 'look' | 'warn' | undefined;
    progress?: boolean;
    thin?: boolean;
  } = $props();
  const share = $derived(Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)));
  const shown = $derived(value > 1 ? 'warn' : tone);
</script>

<div
  class="meter {shown ?? ''}"
  class:thin
  role={progress ? 'progressbar' : 'meter'}
  aria-label={label}
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={Math.round(share * 100)}
  aria-valuetext={text}
>
  <span class="fill" style:width="{share * 100}%"></span>
  {#if text && !thin}<span class="text">{text}</span>{/if}
</div>

<style>
  .meter {
    position: relative;
    height: 1.35rem;
    min-width: 0;
    overflow: hidden;
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-field);
  }
  .thin {
    height: 4px;
    border: 0;
    border-radius: 2px;
    background: var(--cell-ui-hover);
  }
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--cell-ui-accent-soft);
    transition: width 200ms var(--cell-ui-ease);
  }
  .thin .fill {
    background: var(--cell-ui-soft);
  }
  .look .fill {
    background: color-mix(in srgb, var(--cell-ui-look) 30%, transparent);
  }
  .warn .fill {
    background: color-mix(in srgb, var(--cell-ui-danger) 30%, transparent);
  }
  .thin.look .fill {
    background: var(--cell-ui-look);
  }
  .thin.warn .fill {
    background: var(--cell-ui-danger);
  }
  .text {
    position: relative;
    display: block;
    padding: 0 0.5rem;
    color: var(--cell-ui-soft);
    font: 0.72rem/1.35rem var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .warn .text {
    color: var(--cell-ui-danger);
  }
  @media (prefers-reduced-motion: reduce) {
    .fill {
      transition: none;
    }
  }
</style>
