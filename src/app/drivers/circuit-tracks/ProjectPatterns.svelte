<script lang="ts">
  // A Circuit Tracks project's patterns (`src/core/circuit/project.ts`): those holding notes listed by track, with their
  // steps and rate, each saved as a score of its own (a MIDI file of one loop), or all of them at once.
  import { madeScorePages, patternLabel, patternMidi, projectName, RATE_NAMES, readPatterns, writeMidi, type ItemPage, type LibraryFile, type Pattern } from '../../../core';
  import Table from '../../../ui/Table.svelte';
  import { sha256 } from '../../../web/codec';
  import { change } from '../../changes.svelte';
  import { fileOf } from '../../page-file';
  import { now, session } from '../../session.svelte';

  let { page }: { page: ItemPage } = $props();

  let read = $state<{ name: string; patterns: readonly Pattern[] } | { problem: string } | null>(null);
  $effect(() => {
    const p = page;
    read = null;
    fileOf(p).then(
      (bytes) => {
        const all = readPatterns(bytes);
        read = 'problem' in all ? all : { name: projectName(bytes), patterns: all.filter((x) => x.notes.length) };
      },
      (e: unknown) => (read = { problem: e instanceof Error ? e.message : String(e) }),
    );
  });

  const COLUMNS = [
    { id: 'pattern', label: 'Pattern' },
    { id: 'notes', label: 'Notes', align: 'end' as const, width: '5rem' },
    { id: 'steps', label: 'Steps', align: 'end' as const, width: '6rem' },
    { id: 'rate', label: 'Rate', width: '5rem' },
    { id: 'save', label: '', align: 'end' as const, width: '9rem' },
  ];

  /** Patterns saved as scores under `scores/<project>`, each a loop of its own, the project their source. */
  function save(patterns: readonly Pattern[], project: string): void {
    void change('Saving patterns as scores…', async () => {
      const taken = new Set<string>();
      const files: LibraryFile[] = [];
      for (const p of patterns) {
        const title = `${project} · ${patternLabel(p)}`;
        const made = await madeScorePages({
          dir: 'scores',
          title,
          bytes: writeMidi(patternMidi(p, title)),
          sha256,
          source: `[[${page.name}]]`,
          about: `${patternLabel(p)} of the Circuit Tracks project [[${page.name}]]: one loop of its steps, on the track's default channel.`,
          taken: (n) => taken.has(n) || session.taken(n),
          added: now(),
          tags: ['circuit-tracks'],
        });
        if ('problem' in made) throw new Error(made.problem);
        taken.add(made.name);
        files.push(...made.files);
      }
      return { say: `Saved ${patterns.length} pattern${patterns.length === 1 ? '' : 's'} of ${project} as scores.`, write: files };
    });
  }
</script>

<section class="patterns" aria-label="Patterns">
  <p class="soft">A Circuit Tracks project: it plays on the device with its pack’s samples and patches, by slot.</p>
  {#if !read}
    <p class="soft">Reading its patterns…</p>
  {:else if 'problem' in read}
    <p class="soft">Its patterns can’t be read: {read.problem}</p>
  {:else if !read.patterns.length}
    <p class="soft">No pattern of it holds a note.</p>
  {:else}
    {@const r = read}
    <div class="head">
      <h3>Patterns</h3>
      <button type="button" class="small" disabled={session.busy} onclick={() => save(r.patterns, r.name || page.title)}>Save all as scores</button>
    </div>
    <Table columns={COLUMNS} rows={r.patterns} key={(p) => `${p.track}-${p.index}`} label="Patterns with notes">
      {#snippet cell(p, c)}
        {#if c.id === 'pattern'}
          {patternLabel(p)}
        {:else if c.id === 'notes'}
          <span class="num">{p.notes.length}</span>
        {:else if c.id === 'steps'}
          <span class="num soft">{Math.min(p.first, p.last) + 1}–{Math.max(p.first, p.last) + 1}</span>
        {:else if c.id === 'rate'}
          <span class="soft">{RATE_NAMES[p.rate]}</span>
        {:else}
          <button type="button" class="small" disabled={session.busy} onclick={() => save([p], r.name || page.title)}>Save as score</button>
        {/if}
      {/snippet}
    </Table>
  {/if}
</section>

<style>
  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2, 0.5rem);
  }
  h3 {
    margin: 0;
    font-size: 1rem;
  }
</style>
