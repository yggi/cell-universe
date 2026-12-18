<script lang="ts">
  // A gauge (cell-universe decision 089, staged for cell-ui's ui layer, decision 061): one reading large, its unit, a
  // line under it and, where it has one, its level from 0 to 1 as a bar. Grey while all is well; its figure amber to
  // look at and red to warn; on the hairline while it works or is live, as a lamp is.
  import Hairline from './Hairline.svelte';

  let {
    label,
    state,
    says,
    value = '',
    unit = '',
    detail = '',
    level = undefined,
    beat = 500,
    href,
  }: {
    label: string;
    state: 'off' | 'normal' | 'working' | 'live' | 'look' | 'warn';
    says: string;
    value?: string;
    unit?: string | undefined;
    detail?: string | undefined;
    level?: number | undefined;
    beat?: number;
    href?: string | undefined;
  } = $props();
</script>

<svelte:element this={href ? 'a' : 'div'} class="gauge {state}" {href} title={says} role={href ? undefined : 'group'} aria-label="{label}: {says}">
  <span class="name">{label}</span>
  <span class="reading">
    <b>{value}</b>{#if unit}<span class="unit">{unit}</span>{/if}
  </span>
  {#if level !== undefined}<span class="bar"><span style:width="{Math.round(Math.max(0, Math.min(1, level)) * 100)}%"></span></span>{/if}
  {#if detail}<span class="detail">{detail}</span>{/if}
  {#if state === 'working'}<Hairline motion="rotating" />
  {:else if state === 'live'}<Hairline motion="throbbing" {beat} />{/if}
</svelte:element>

<style>
  .gauge {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
    padding: 0.55rem 0.75rem 0.6rem;
    overflow: hidden;
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
    text-decoration: none;
  }
  a.gauge:hover {
    background: var(--cell-ui-hover);
  }
  .name {
    font: 650 0.62rem/1 var(--cell-ui-sans);
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--cell-ui-soft);
  }
  .reading {
    display: flex;
    align-items: baseline;
    gap: 0.35rem;
    min-width: 0;
    white-space: nowrap;
  }
  /* the reading is never squeezed: its unit gives way first */
  b {
    flex: none;
    max-width: 100%;
    overflow: hidden;
    font: 600 1.45rem/1.1 var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
    text-overflow: ellipsis;
  }
  .unit,
  .detail {
    overflow: hidden;
    font: 0.7rem var(--cell-ui-mono);
    color: var(--cell-ui-soft);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bar {
    display: block;
    height: 4px;
    background: var(--cell-ui-line);
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--cell-ui-text);
  }
  .off b {
    color: var(--cell-ui-faint);
  }
  .look b {
    color: var(--cell-ui-look);
  }
  .look .bar span {
    background: var(--cell-ui-look);
  }
  .warn b {
    color: var(--cell-ui-danger);
  }
  .warn .bar span {
    background: var(--cell-ui-danger);
  }
</style>
