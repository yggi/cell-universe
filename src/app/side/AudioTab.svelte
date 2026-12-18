<script lang="ts">
  // The audio tab (decision 076): what plays and where it is heard, the output everything the app plays goes to, the
  // audio interfaces plugged in with the devices they are, recording in the background (decision 088), and a picture of
  // what is heard.
  import { background } from '../background.svelte';
  import { devices } from '../devices.svelte';
  import Icon from '../Icon.svelte';
  import { output } from '../output.svelte';
  import OutputPicker from '../OutputPicker.svelte';
  import OutputRouting from '../OutputRouting.svelte';
  import { playback } from '../playback.svelte';
  import Readhead from '../Readhead.svelte';
  import { hrefOf, pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import BackgroundRecord from './BackgroundRecord.svelte';
  import Hear from './Hear.svelte';
  import Section from './Section.svelte';
  import { Dot } from '@yggi/cell-ui/ui';

  const nowPage = $derived(playback.now?.page ? session.library?.pages.get(playback.now.page) : undefined);
  const where = $derived(output.label || "the system's default");
  let adding = $state('');
  async function add(a: (typeof devices.audio)[number]) {
    adding = a.name;
    try {
      await devices.add({ audio: a, ...(devices.companionOf(a) ? { midi: devices.companionOf(a) } : {}) });
    } finally {
      adding = '';
    }
  }
</script>

<Section title="Playing">
  {#snippet actions()}{#if playback.now}<button onclick={() => playback.stop()}><Icon name="stop" size="0.9em" /> Stop</button>{/if}{/snippet}
  {#if playback.now}
    <p>
      {#if nowPage}<a href={pageHref(nowPage)}>{playback.now.title}</a>{:else}{playback.now.title}{/if}
      <span class="soft small"> · {playback.now.through ?? where}</span>
    </p>
    <Readhead />
  {:else}
    <p class="soft small">Nothing plays. What plays is heard on {where}.</p>
  {/if}
</Section>

<Section title={background.running ? 'Recording' : 'Record'}>
  <BackgroundRecord />
</Section>

<Section title="Output">
  <OutputPicker />
  <OutputRouting />
</Section>

<Section title="Audio interfaces">
  {#snippet actions()}<button onclick={() => void devices.scanAudio()} title="List the audio interfaces again"><Icon name="sync" size="0.9em" /> Look again</button>{/snippet}
  {#if devices.audio.length}
    <ul class="rows">
      {#each devices.audio as a (a.name)}
        {@const page = devices.pageForAudio(a)}
        <li>
          <Dot tone="on" />
          <span class="grow" title={a.name}>
            {#if page}<a href={hrefOf('devices', page.name)}>{page.title}</a>{:else}{a.name}{/if}
          </span>
          <span class="tagline">{[a.input && 'in', a.output && 'out'].filter(Boolean).join(' · ')}</span>
          {#if !page}<button class="ghost" disabled={adding === a.name} onclick={() => void add(a)}>Add</button>{/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="soft small">No audio interface found. A browser names them once it has been allowed a microphone (Record asks).</p>
  {/if}
</Section>

<Section title="What you hear">
  <Hear />
</Section>
