<script lang="ts">
  // A kept template's page (`format: midi-template`): what each of its controls sends, read from its frontmatter, and
  // the device it was read from.
  import { driverOf, templateOfPage, type ItemPage } from '../../core';
  import TemplateTable from '../device/TemplateTable.svelte';

  let { page }: { page: ItemPage } = $props();
  const template = $derived(templateOfPage(page.meta));
  const store = $derived(typeof page.meta.driver === 'string' ? driverOf(page.meta.driver)?.templates : undefined);
</script>

{#if template}
  <section>
    <h2 class="label">{store?.label.replace(/s$/, '') ?? 'Template'} {template.index + 1} · <span class="num">{template.controls.length}</span> controls</h2>
    <TemplateTable controls={template.controls} {...store ? { trackChannel: store.trackChannel } : {}} />
  </section>
{/if}
