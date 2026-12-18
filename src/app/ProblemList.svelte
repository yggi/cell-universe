<script lang="ts">
  // The problems, each with what can be done about it (decision 174): a page's problem names its page and line and offers
  // to take the page away (asked, and undone as any change) or to ignore it; an action's is ignored, which puts it away.
  // Ignore all puts every one shown away; a page's ignored stays so in this browser until what it says changes.
  import { dialogs } from './dialogs.svelte';
  import { change } from './changes.svelte';
  import { devices } from './devices.svelte';
  import { session, type Problem } from './session.svelte';

  let { limit = 30 }: { limit?: number } = $props();
  const shown = $derived(session.shownProblems);

  async function takeAway(p: Problem) {
    if (!p.page) return;
    const path = `${p.page}.md`;
    const yes = await dialogs.ask({
      title: `Take ${p.page} away?`,
      body: 'Its page could not be read, so nothing in the library uses it. Undo brings it back as it is.',
      list: [path],
      confirm: 'Take it away',
      danger: true,
    });
    if (yes) await change(`Taking ${p.page} away…`, () => ({ say: `${p.page} taken away.`, remove: [path] }));
  }
</script>

{#if shown.length || devices.error}
  <ul class="problems" aria-label="Problems">
    {#if devices.error}<li><span class="what">{devices.error}</span></li>{/if}
    {#each shown.slice(0, limit) as p (p.key)}
      <li>
        <span class="what">
          {#if p.page}<code>{p.page}</code><span class="num">:{p.line}</span> {p.text.slice(`${p.page}:${p.line} `.length)}{:else}{p.text}{/if}
        </span>
        <span class="acts">
          {#if p.page}<button class="ghost" onclick={() => takeAway(p)}>Take away</button>{/if}
          <button class="ghost" onclick={() => session.ignoreProblems([p.key])}>Ignore</button>
        </span>
      </li>
    {/each}
    {#if shown.length > limit}<li class="soft">and {shown.length - limit} more</li>{/if}
  </ul>
{/if}
{#if session.ignoredProblems}
  <p class="ignored soft">
    {session.ignoredProblems} ignored <button class="ghost" onclick={() => session.unignoreProblems()}>Show again</button>
  </p>
{/if}

<style>
  .problems {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.5rem;
    padding: 0.3rem 0;
    border-bottom: 1px solid var(--line);
    font-size: 0.8rem;
  }
  li:last-child {
    border-bottom: 0;
  }
  .what {
    flex: 1 1 12rem;
    min-width: 0;
    color: var(--warn);
    overflow-wrap: anywhere;
  }
  .acts {
    display: flex;
    gap: 0.2rem;
    margin-left: auto;
  }
  button {
    min-height: 24px;
    padding: 0 0.45rem;
    font-size: 0.72rem;
  }
  .ignored {
    margin: 0.3rem 0 0;
    font-size: 0.75rem;
  }
</style>
