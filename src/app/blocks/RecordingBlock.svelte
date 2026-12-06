<script lang="ts">
  // A recording's body (decisions 028 and 030): its sample editor, drawn from kept peaks until its file arrives, and what
  // its file says it is.
  import { readWavInfo, type ItemPage } from '../../core';
  import { seconds } from '../kinds';
  import { opened } from '../opened.svelte';
  import SampleEditor from '../SampleEditor.svelte';
  import Readout from './Readout.svelte';

  let { page }: { page: ItemPage } = $props();
  const info = $derived(opened.file ? readWavInfo(opened.file) : null);
  const facts = $derived(
    info && !('problem' in info)
      ? ([
          ['Rate', `${info.rate} Hz`],
          ['Channels', info.channels === 1 ? 'mono' : String(info.channels)],
          ['Depth', `${info.bits}-bit`],
          ['Length', seconds(info.frames / info.rate)],
        ] as const)
      : [],
  );
</script>

{#if opened.file || opened.peaks}<SampleEditor {page} wav={opened.file} peaks={opened.peaks} />{:else}<div class="blank"></div>{/if}
<Readout {facts} />

<style>
  .blank {
    height: 160px;
  }
</style>
