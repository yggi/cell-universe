<script lang="ts">
  // The files on a device's card (decision 218): folder by folder, backed up into the library in one press, and a backup
  // put back whole or file by file; those a backup has and the card doesn't are shown among them. A song on it is taken
  // into the library as a score and a play (decision 223), or put on another device that plays songs (decision 224).
  import { untrack } from 'svelte';
  import { cardPlace, songsAmong, type DevicePage } from '../../../core';
  import { devices } from '../../devices.svelte';
  import { card, givesOf } from './card.svelte';
  import { copySong, hasTracks, songPlayers, takeSong } from './songs';

  let { page }: { page: DevicePage } = $props();
  const folders = $derived(givesOf(page)?.folders ?? []);
  const online = $derived(!!devices.foundFor(page));
  const now = $derived(card.of(page));
  const files = $derived(now.files ?? []);
  const backups = $derived(card.backups(page));
  const songs = $derived(songsAmong(files.map((f) => f.path)));
  const players = $derived(songPlayers(page));
  let chosen = $state('');
  const backup = $derived(backups.find((b) => b.page.name === chosen) ?? backups[0]);
  const ready = $derived(online && !now.busy && !!now.room?.there);

  // read as it is opened, and as the device comes back
  $effect(() => {
    if (online) untrack(() => void card.read(page));
  });

  /** A folder's files, and those the backup shown has and the card, once read, doesn't. */
  const rows = (folder: string) => {
    const there = files.filter((f) => f.path.startsWith(`${folder}/`)).map((f) => ({ path: f.path, file: f as typeof f | undefined }));
    const has = new Set(there.map((r) => r.path));
    const missing = now.files ? [...(backup?.files.keys() ?? [])].filter((p) => p.startsWith(`${folder}/`) && !has.has(p)).map((path) => ({ path, file: undefined })) : [];
    return [...there, ...missing].sort((a, b) => a.path.localeCompare(b.path));
  };
  const title = (folder: string) => folder.slice(1, 2).toUpperCase() + folder.slice(2);
  const size = (n: number) => (n < 1000 ? `${n} B` : n < 1e6 ? `${(n / 1000).toFixed(1)} kB` : n < 1e9 ? `${Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(1)} GB`);
  const when = (taken: string) => new Date(taken).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const count = (n: number) => `${n} file${n === 1 ? '' : 's'}`;
</script>

<section class="card" aria-label="Card">
  {#if !online}<p class="soft small">Plug in {page.title} to see what is on its card.</p>{/if}
  {#if now.problem}<p class="warn small">Not read: {now.problem}.</p>{/if}
  {#if online && now.room && !now.room.there}<p class="warn small">{page.title} has no card in it that it can read (FAT32).</p>{/if}
  <div class="bar">
    <button type="button" class="primary" disabled={!ready || !files.length} onclick={() => void card.backUp(page)}>{now.busy || 'Back up'}</button>
    {#if now.room?.there}<span class="soft small">{count(files.length)}, {size(now.room.free)} free</span>{/if}
  </div>
  {#if backup}
    <div class="bar">
      <label class="small">
        Backup
        <select value={backup.page.name} onchange={(e) => (chosen = e.currentTarget.value)} aria-label="A backup">
          {#each backups as b (b.page.name)}<option value={b.page.name}>{when(b.page.taken)}, {count(b.files.size)}</option>{/each}
        </select>
      </label>
      <button type="button" disabled={!ready} onclick={() => void card.putBack(page, backup)}>Put it back</button>
    </div>
  {:else}
    <p class="soft small">No backup yet: it keeps every file here in the library, each once.</p>
  {/if}
  {#each folders as folder (folder)}
    {@const shown = rows(folder)}
    {#if shown.length}
      <h3>{title(folder)}</h3>
      {#each songs.filter((s) => s.folder.startsWith(`${folder}/`)) as s (s.folder)}
        <div class="bar song">
          <span class="name">{s.name}</span>
          <span class="soft small">{count(s.files.length)}</span>
          {#if hasTracks(page)}<button type="button" class="small" disabled={!ready} aria-label="Take {s.name}" onclick={() => void takeSong(page, s)}>Take as a score</button>{/if}
          {#each players as p (p.name)}
            <button type="button" class="small" disabled={!ready || !!card.of(p).busy} aria-label="Put {s.name} on {p.title}" onclick={() => void copySong(page, s, p)}>
              Put on {p.title}
            </button>
          {/each}
        </div>
      {/each}
      <ul>
        {#each shown as r (r.path)}
          {@const { name } = cardPlace(r.path, folders)}
          <li class:gone={!r.file}>
            <span class="name" title={r.path}>{name}</span>
            {#if r.file}
              <span class="soft small">{size(r.file.size)}</span>
              <button type="button" class="small" disabled={!ready} aria-label="Erase {name}" onclick={() => void card.erase(page, r.file!)}>Erase</button>
            {:else}
              <span class="soft small">in the backup only</span>
              <button type="button" class="small" disabled={!ready} aria-label="Put {name} back" onclick={() => void card.putBack(page, backup!, [r.path])}>Put back</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/each}
  {#if now.leftOut}<p class="soft small">{count(now.leftOut)} more, with names that can’t be reached from here (accents, or too long).</p>{/if}
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  h3,
  p {
    margin: 0;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
  }
  .bar label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
    gap: 0.3rem 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    min-width: 0;
  }
  li .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  li.gone .name {
    color: var(--soft);
  }
  li button.small {
    margin-left: auto;
    flex-shrink: 0;
  }
  li .soft {
    white-space: nowrap;
  }
  .small {
    font-size: 0.85rem;
  }
  .warn {
    color: var(--warn);
  }
</style>
