<script lang="ts">
  // Home (decisions 017, 089 and 174): the library's own page `views/screens/home.md` drawn whole on one screen, its
  // blocks in its layout's areas: the setup now as a control room draws its plant, and the status grid beside it. The
  // page is the person's to change (Edit the home, among the library's actions in its head); where it is gone the home
  // is drawn as it was first written. An old format waits above it to be upgraded.
  import { FORMAT, LIBRARY_PAGE, homePage, isPastHome, migrateLibrary, readEntry, screenPageName, type LibraryPage } from '../core';
  import ActionBar from './ActionBar.svelte';
  import { change } from './changes.svelte';
  import Laid from './Laid.svelte';
  import { session } from './session.svelte';
  import { setups } from './setups.svelte';

  const NAME = screenPageName('home');
  const library = $derived(session.library);
  const own = $derived(library?.pages.get(NAME));
  const fallback = (() => {
    const read = readEntry(NAME, homePage().data as string);
    return 'page' in read ? read.page : undefined;
  })();
  // a home still as the app wrote an older one was never the person's: drawn as the home is first written now (decision 174)
  const page = $derived<LibraryPage | undefined>(own && !isPastHome(own) ? own : fallback);
  const old = $derived(library?.format && library.format !== FORMAT);

  const upgrade = () =>
    change('Upgrading the library…', async () => {
      if (!session.store || !library) return null;
      const texts: Record<string, string> = { [`${LIBRARY_PAGE}.md`]: await session.textOf(LIBRARY_PAGE) };
      for (const name of library.pages.keys()) texts[`${name}.md`] = await session.textOf(name);
      const files = migrateLibrary(texts, setups.jacksOf, setups.placeOf);
      return { say: `The library is in ${FORMAT} now: ${files.length} page${files.length === 1 ? '' : 's'} rewritten, a line or two each.`, write: files };
    });
</script>

<div class="home">
  <header>
    <h1>Home</h1>
    <span class="where num">
      {library?.name ? `${library.name} · ` : ''}{library?.format ?? FORMAT} · {session.store?.label}{session.backend
        ? ` · SilverBullet ${session.backend.space}`
        : session.mirror
          ? ` · mirrored to ${session.mirror.folder.name}`
          : ''}
    </span>
    <div class="acts"><ActionBar /></div>
  </header>
  {#if old}
    <section class="alert">
      <p><strong>This library is in {library?.format}.</strong> It reads as it is; upgrading writes {FORMAT}, a line or two a page.</p>
      <button class="primary" disabled={session.busy} onclick={upgrade}>Upgrade the library</button>
    </section>
  {/if}
  {#if page}<div class="laid"><Laid body={page.body} {page} fill /></div>{/if}
</div>

<style>
  .home {
    display: flex;
    flex-direction: column;
    gap: 10px;
    height: 100%;
    min-height: 0;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.9rem;
    min-width: 0;
  }
  h1 {
    margin: 0;
    font-size: var(--fs-l);
    font-weight: 800;
  }
  .where {
    flex: 1 1 8rem;
    min-width: 0;
    overflow: hidden;
    font-size: 0.72rem;
    color: var(--soft);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .acts {
    min-width: 0;
  }
  .acts :global(.actions > button),
  .acts :global(.dots) {
    min-height: 28px;
    font-size: 0.78rem;
  }
  .alert {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--look);
    background: var(--look-soft);
  }
  .alert p {
    flex: 1;
    margin: 0;
    font-size: 0.85rem;
  }
  .laid {
    flex: 1;
    min-height: 0;
  }
  @media (max-width: 760px) {
    .home {
      height: auto;
    }
  }
</style>
