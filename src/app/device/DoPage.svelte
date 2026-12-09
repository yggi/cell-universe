<script lang="ts">
  // A device's Manage part (decisions 091 and 130), or any of 091's groups: what can be done with it, a card for each group by when it is safe (Control while
  // performing, Edit while preparing, Manage never in front of an audience), each thing in it with how it stands; a thing with a page of its own opens there, an
  // action runs from here. A group with nothing in it for this device is left out.
  import type { DevicePage } from '../../core';
  import { activitiesHere, DO_GROUPS, partOfActivity, type Activity, type DoGroup } from '../contrib';
  import Icon from '../Icon.svelte';
  import { partHref } from '../route.svelte';
  import { session } from '../session.svelte';

  /** `groups`: those drawn (Manage's alone on its part, decision 130). */
  let { page, groups: only = ['control', 'edit', 'manage'] }: { page: DevicePage; groups?: readonly DoGroup[] } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const activities = $derived(activitiesHere(subject));
  const groups = $derived(
    DO_GROUPS.filter((g) => only.includes(g.id))
      .map((g) => ({ ...g, items: activities.filter((a) => a.group === g.id) }))
      .filter((g) => g.items.length),
  );
  const run = (a: Activity) => (a.action!.run as (s: typeof subject) => unknown)(subject);
</script>

<div class="groups">
  {#each groups as g (g.id)}
    <section class="group" aria-label={g.label}>
      <h2 class="label">{g.label}</h2>
      <p class="soft hint">{g.hint}</p>
      <p class="when">{g.when}</p>
      <ul>
        {#each g.items as a (a.id)}
          <li>
            {#if a.block}
              <a class="act" href={partHref(page, `${partOfActivity(a)}/${a.id}`)}>
                {#if a.icon}<Icon name={a.icon} />{/if}<span class="t">{a.label}</span><span class="go" aria-hidden="true">›</span>
              </a>
            {:else}
              <button class="act" onclick={() => run(a)} disabled={session.busy && !a.action?.idle}>
                {#if a.icon}<Icon name={a.icon} />{/if}<span class="t">{a.label}</span>
              </button>
            {/if}
            {#if a.brief}<span class="soft brief">{a.brief}</span>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>

<style>
  .groups {
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
    align-content: start;
  }
  .group {
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.8rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  h2,
  p {
    margin: 0;
  }
  .hint,
  .when {
    font-size: 0.8rem;
  }
  .when {
    color: var(--text);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.4rem;
  }
  li {
    display: grid;
    gap: 0.15rem;
  }
  .act {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 40px;
    padding: 0 0.75rem;
    border: 1px solid var(--line-strong);
    border-radius: 4px;
    color: var(--text);
    text-decoration: none;
    background: none;
    width: 100%;
    font-size: 0.9rem;
  }
  a.act:hover {
    border-color: var(--accent);
  }
  .t {
    flex: 1;
    text-align: left;
  }
  .go {
    color: var(--soft);
  }
  .brief {
    font-size: 0.78rem;
    padding-left: 0.2rem;
  }
</style>
