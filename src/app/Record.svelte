<script lang="ts">
  // Recording samples (decisions 024, 031 and 090, #115): the sample recorder, small here and large in its sheet on a
  // tap, and below it the session's takes, newest first, each already a page in the library. Long and multitrack
  // recording is the audio tab's, in the background (decision 088).
  import ViewHead from './ViewHead.svelte';
  import { onMount } from 'svelte';
  import { recorder as r } from './record.svelte';
  import SampleRecorder from './SampleRecorder.svelte';
  import Takes from './Takes.svelte';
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
  <Takes />
</section>

<style>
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
  .link {
    border: 0;
    background: none;
    padding: 0;
    min-height: 0;
    color: var(--accent);
    text-decoration: underline;
    font: inherit;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
  }
  .small {
    font-size: 0.85em;
  }
</style>
