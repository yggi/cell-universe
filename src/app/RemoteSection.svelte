<script lang="ts">
  // A remote repository's page in the context (decision 040): where it is, that it is read-only, its tags; made the
  // person's, it is copied home.
  import { isItem } from '../core';
  import type { SubjectOf } from './contrib/types';
  import KindTag from './KindTag.svelte';
  import { remotes } from './remotes.svelte';
  import { route, hrefOf } from './route.svelte';
  import { session } from './session.svelte';

  let { subject }: { subject: SubjectOf<'page'> } = $props();
  const page = $derived(subject.page);
  const root = $derived(remotes.rootOf(page.name));
  const state = $derived(root ? remotes.states.get(root) : undefined);
  const mine = $derived(!remotes.made(page.name) && isItem(page) && !!page.cells);
</script>

<div class="ident">
  <KindTag {page} big />
  <div>
    <strong>{page.title}</strong>
    <span class="path mono">{page.name}</span>
  </div>
</div>
<p class="soft">
  Read-only, from <a href={hrefOf('repositories', root)}>{session.library?.pages.get(root ?? '')?.title ?? root}</a>{#if state?.tag}&nbsp;at <code>{state.tag}</code>{/if}: read
  where it is, never copied.{#if mine}&nbsp;Make it yours to change it: it is copied home, its source this page.{/if}
</p>
{#if state?.address && root}<p>
    <a
      href="{state.address}/{page.name
        .slice(root.length + 1)
        .split('/')
        .map(encodeURIComponent)
        .join('/')}"
      target="_blank"
      rel="noopener"
    >
      Open in SilverBullet
    </a>, where it is edited.
  </p>{/if}
{#if page.tags.length}<p class="tags">
    {#each page.tags as t, i (i)}<span class="tag">{t}</span>{/each}
  </p>{/if}
{#if remotes.made(page.name)}<p class="soft">
    Made by the adapter from a folder or a document: <button class="ghost" onclick={() => route.go('repositories', root ?? null)}>its repository</button>.
  </p>{/if}

<style>
  .ident {
    display: flex;
    gap: var(--gap);
    align-items: center;
  }
  .ident div {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .path {
    font-size: 0.75rem;
    color: var(--faint);
    overflow-wrap: anywhere;
  }
  .tags {
    display: flex;
    gap: 0.3rem;
    flex-wrap: wrap;
  }
  .tag {
    font-size: 0.75rem;
    padding: 0 0.4rem;
    border: 1px solid var(--line);
    border-radius: 999px;
  }
</style>
