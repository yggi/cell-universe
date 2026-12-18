<script lang="ts">
  // A ```journal block (decision 089): what happened last, newest first (`JournalList`). `limit 6` in its text, or
  // `limit=6`, keeps so many; all is the system tab's list of changes. The home's journal is its context's History now
  // (decision 174); the block stays for a page that wants one.
  import type { FenceProps } from '../contrib/types';
  import JournalList from '../journal/JournalList.svelte';
  import { sidebar } from '../sidebar.svelte';

  let { text, args, fill = false }: FenceProps = $props();
  const limit = $derived(Math.max(1, Number(args.limit ?? /limit\s+(\d+)/.exec(text)?.[1]) || 8));
</script>

<section class="journal" class:fill aria-label="Journal">
  <div class="head">
    <h2 class="label">Journal</h2>
    <button class="ghost all" onclick={() => sidebar.toggle('system')}>All changes</button>
  </div>
  <JournalList {limit} {fill} />
</section>

<style>
  .journal {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--line);
    background: var(--panel);
  }
  .fill {
    height: 100%;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 24px;
    margin-bottom: 0.2rem;
  }
  h2 {
    margin: 0;
  }
  .all {
    min-height: 24px;
    padding: 0 0.4rem;
    font-size: 0.72rem;
    color: var(--soft);
  }
</style>
