<script lang="ts">
  // A check's verdict beside its heading (decisions 098 and 101): the ui layer's pill, grey while clear, amber to look,
  // red where it warns or is blocked.
  import type { CheckVerdict } from '../core';
  import { Pill } from '@yggi/cell-ui/ui';

  let { verdict }: { verdict: CheckVerdict } = $props();
  const TONE = { clear: 'on', look: 'look', warn: 'warn', blocked: 'warn' } as const;
</script>

<span class="verdict"><Pill tone={TONE[verdict]}>{verdict}</Pill></span>
