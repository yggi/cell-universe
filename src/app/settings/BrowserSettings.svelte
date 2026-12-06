<script lang="ts">
  // What this browser keeps by stores of its own (decision 050): light or dark (decision 017) and the audio output
  // (decision 046), shown in the Settings view beside the declared settings.
  import AudioOutput from '../AudioOutput.svelte';
  import { theme } from '../theme.svelte';
</script>

<div class="row">
  <span class="label">Light or dark</span>
  <div class="how" role="radiogroup" aria-label="Light or dark">
    <button class="ghost" role="radio" aria-checked={theme.mode === 'dark'} onclick={() => theme.mode !== 'dark' && theme.toggle()}>Dark</button>
    <button class="ghost" role="radio" aria-checked={theme.mode === 'light'} onclick={() => theme.mode !== 'light' && theme.toggle()}>Light</button>
  </div>
</div>
<div class="row">
  <span class="label">Audio output</span>
  <div class="how"><AudioOutput /></div>
</div>

<style>
  .row {
    display: grid;
    grid-template-columns: minmax(12rem, 1fr) minmax(14rem, 1.2fr);
    gap: 0.5rem 1rem;
    align-items: center;
    padding: 0.6rem 0;
    border-top: 1px solid var(--line);
  }
  .label {
    font-weight: 600;
  }
  .how {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  [aria-checked='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  @media (max-width: 640px) {
    .row {
      grid-template-columns: 1fr;
    }
  }
</style>
