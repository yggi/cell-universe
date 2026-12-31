<script lang="ts">
  // A template's controls, each what it sends, on which channel and over which range: the Templates section's and a kept
  // template page's table alike.
  import { rangeText, sendsText, type TemplateControl } from '../../core';

  let {
    controls,
    trackChannel = 'the channel of the track chosen',
    plays,
    playsLabel = 'Plays',
  }: {
    controls: readonly TemplateControl[];
    trackChannel?: string;
    /** What a control plays on the device it is for, by that device's name for it. */
    plays?: ((c: TemplateControl) => string | undefined) | undefined;
    playsLabel?: string | undefined;
  } = $props();
  const channelText = (c: TemplateControl) => (c.channel === 'track' ? trackChannel : `channel ${c.channel}`);
</script>

<table>
  <thead>
    <tr>
      <th>Control</th>{#if plays}<th>{playsLabel}</th>{/if}<th>Sends</th><th>On</th><th>Range</th>
    </tr>
  </thead>
  <tbody>
    {#each controls as c (c.control)}
      <tr class:off={c.kind === 'off'}>
        <td>{c.control}</td>
        {#if plays}<td class="plays">{plays(c) ?? ''}</td>{/if}
        <td class="mono">{sendsText(c)}</td>
        <td>{c.kind === 'off' ? '' : channelText(c)}</td>
        <td class="num">{c.kind === 'off' ? '' : rangeText(c)}</td>
      </tr>
    {/each}
  </tbody>
</table>

<style>
  table {
    border-collapse: collapse;
    width: 100%;
    max-width: 44rem;
    font-size: 0.85rem;
  }
  th {
    text-align: left;
    font-weight: normal;
    color: var(--soft);
    font-size: 0.75rem;
  }
  th,
  td {
    padding: 0.3rem 0.6rem 0.3rem 0;
    border-bottom: 1px solid var(--line);
  }
  tr.off td {
    color: var(--soft);
  }
  .plays {
    font-weight: 600;
  }
  .mono {
    font-family: var(--mono);
  }
</style>
