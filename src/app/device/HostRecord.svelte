<script lang="ts">
  // This computer's Use › Record (decision 150): the sample recorder and the background recorder on one sub-page, each as
  // the Record view and the audio tab draw it, then this session's takes. What it records goes into the library, not
  // onto a device's medium (decision 150's gap 3), so it is no driver's `recorder`.
  import { onMount } from 'svelte';
  import { recorder } from '../record.svelte';
  import SampleRecorder from '../SampleRecorder.svelte';
  import BackgroundRecord from '../side/BackgroundRecord.svelte';
  import { background } from '../background.svelte';
  import Takes from '../Takes.svelte';
  import Section from '../../ui/Section.svelte';

  onMount(() => void recorder.recover());
</script>

<div class="record">
  <div class="row">
    <Section title="Samples" level={3}>
      <SampleRecorder />
      <p class="soft">Its last seconds always held, each sound marked; tap the picture for the whole recorder.</p>
    </Section>
    <Section title={background.running ? 'Recording in the background' : 'In the background'} level={3}>
      <BackgroundRecord />
      <p class="soft">For hours, or several inputs at once.</p>
    </Section>
  </div>
  <section class="takes" aria-label="This session's takes"><Takes /></section>
</div>

<style>
  .record {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
  .row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    gap: 1rem 1.4rem;
  }
  .soft {
    color: var(--soft);
    font-size: 0.85em;
    margin: 0.4rem 0 0;
  }
</style>
