<script lang="ts">
  // What this browser keeps by stores of its own (decision 050): light or dark (decision 017) and the audio output
  // (decision 046), shown in the Settings view beside the declared settings.
  import AudioOutput from '../AudioOutput.svelte';
  import { theme } from '../theme.svelte';
  import Segmented from '../../ui/Segmented.svelte';
</script>

<div class="row cell-ui-split">
  <span class="label">Light or dark</span>
  <div class="how">
    <Segmented
      label="Light or dark"
      value={theme.mode}
      onchange={() => theme.toggle()}
      options={[
        { value: 'dark', label: 'Dark' },
        { value: 'light', label: 'Light' },
      ]}
    />
  </div>
</div>
<div class="row cell-ui-split">
  <span class="label">Audio output</span>
  <div class="how"><AudioOutput /></div>
</div>

<style>
  /* what it is beside how it is set, one under the other once either is under 13rem */
  .row {
    --lay-min: 13rem;
    --lay-gap: var(--cell-ui-space-3) var(--cell-ui-space-5);
    align-items: center;
    padding: 0.6rem 0;
    border-top: 1px solid var(--line);
  }
  .label {
    font-weight: 600;
  }
  .how {
    --lay-share: 1.2;
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
</style>
