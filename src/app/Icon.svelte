<script lang="ts">
  // One of the app's icons (icons.ts): the ui layer's glyph, drawn from the app's set by name.
  import { Glyph } from '@yggi/cell-ui/ui';
  import { ICONS, type IconName } from './icons';

  let { name, size = '1.1em' }: { name: IconName; size?: string } = $props();
</script>

<Glyph shape={ICONS[name]} {size} />
