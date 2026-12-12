<script lang="ts">
  // A template's controls, each what it sends, on which channel and over which range: the Templates section's and a kept
  // template page's table alike.
  import { rangeText, sendsText, type TemplateControl } from '../../core';

  let { controls, trackChannel = 'the channel of the track chosen' }: { controls: readonly TemplateControl[]; trackChannel?: string } = $props();
  const channelText = (c: TemplateControl) => (c.channel === 'track' ? trackChannel : `channel ${c.channel}`);
</script>

<table>
  <thead><tr><th>Control</th><th>Sends</th><th>On</th><th>Range</th></tr></thead>
  <tbody>
    {#each controls as c (c.control)}
      <tr class:off={c.kind === 'off'}>
        <td>{c.control}</td>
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
  .mono {
    font-family: var(--mono);
  }
</style>
