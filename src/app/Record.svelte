<script lang="ts">
  // Recording samples (decisions 024, 031 and 089, #115): the sample recorder, small here and large in its sheet on a
  // tap, and below it the session's takes, newest first, each already a page in the library. Long and multitrack
  // recording is the audio tab's, in the background (decision 088).
  import ViewHead from './ViewHead.svelte';
  import { onMount } from 'svelte';
  import { recorder as r } from './record.svelte';
  import SampleRecorder from './SampleRecorder.svelte';
  import TakeRow from './TakeRow.svelte';
  import { sidebar } from './sidebar.svelte';

  onMount(() => void r.recover());
</script>

<ViewHead title="Record">From an audio input · its last seconds always held, each sound marked, kept by hand, armed or directly</ViewHead>

<section class="recorder" aria-label="The sample recorder">
  <SampleRecorder />
  <p class="soft small">
    {r.capture
      ? `${r.capture.label}: ${r.mode === 'preview' ? 'previewing' : r.mode === 'armed' ? 'armed' : 'recording directly'}. Tap the picture for the whole recorder.`
      : 'Tap the picture to open the recorder: A arms, R records, K keeps the slice chosen, H hears it.'}
    For hours, or several inputs at once, record in the background from the <button class="link" onclick={() => sidebar.show('audio')}>audio tab</button>.
  </p>
</section>

<section class="takes" aria-label="This session's takes">
  <div class="takeshead">
    <h2>Takes <span class="soft">{r.takes.length ? `· ${r.takes.length} this session, in recordings/takes` : ''}</span></h2>
    {#if r.takes.length}<button class="ghost" onclick={() => r.clearList()} title="The pages stay in the library">Clear the list</button>{/if}
  </div>
  {#each r.takes as t, i (t.page + t.at)}
    <TakeRow take={t} fresh={i === 0 && !r.current} />
  {:else}
    <p class="soft empty">Every take is saved as a recording the moment it ends, named by its time; rename, chop or drop it here.</p>
  {/each}
</section>

<style>
  h2 {
    font-size: 1.05rem;
    margin: 0;
  }
  section {
    border: 1px solid var(--line);
    background: var(--panel);
    padding: var(--gap);
    min-width: 0;
  }
  section + section {
    margin-top: var(--gap);
  }
  .recorder p {
    margin: 0.5rem 0 0;
  }
  .takeshead {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--gap);
    margin-bottom: 0.5rem;
  }
  .link {
    border: 0;
    background: none;
    padding: 0;
    min-height: 0;
    color: var(--accent);
    text-decoration: underline;
    font: inherit;
  }
  .empty {
    margin: 0.75rem 0 0;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
  }
  .small {
    font-size: 0.85em;
  }
</style>
