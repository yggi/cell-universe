<script lang="ts">
  // A recording's body (decisions 028 and 030): its sample editor, drawn from kept peaks until its file arrives, and what
  // its file says it is where the page's head doesn't say it already (#229: shown once, in the head).
  import { readWavInfo, type ItemPage } from '../../core';
  import { lengthOf, seconds } from '../kinds';
  import { opened } from '../opened.svelte';
  import SampleEditor from '../SampleEditor.svelte';
  import Readout from './Readout.svelte';

  let { page }: { page: ItemPage } = $props();
  const info = $derived(opened.file ? readWavInfo(opened.file) : null);
  const facts = $derived(
    info && !('problem' in info)
      ? ([
          ...(page.rate ? [] : [['Rate', `${info.rate} Hz`] as const]),
          ...(page.channels ? [] : [['Channels', info.channels === 1 ? 'mono' : String(info.channels)] as const]),
          ...(page.bits ? [] : [['Depth', `${info.bits}-bit`] as const]),
          ...(lengthOf(page) !== undefined ? [] : [['Length', seconds(info.frames / info.rate)] as const]),
        ] as const)
      : [],
  );
</script>

{#if opened.file || opened.peaks}<SampleEditor {page} wav={opened.file} peaks={opened.peaks} />{:else}<div class="blank"></div>{/if}
{#if facts.length}<Readout {facts} />{/if}

<style>
  .blank {
    height: 160px;
  }
</style>
