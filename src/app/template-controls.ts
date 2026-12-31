// A template's controls saved on its page, its file written again from what it now sends, so the file is what the page says:
// from the page as it is edited, and from the open changes while it is closed (decision 211).
import { attachmentPath, driverOf, pageHash, templateControlsValue, templateOfPage, withKey, type ItemPage, type TemplateControl } from '../core';
import { sha256 } from '../web/codec';
import { change } from './changes.svelte';
import { session } from './session.svelte';

export function saveControls(page: ItemPage, controls: readonly TemplateControl[]): Promise<boolean> {
  return change(`Saving ${page.title}…`, async () => {
    const template = templateOfPage(page.meta);
    const store = typeof page.meta.driver === 'string' ? driverOf(page.meta.driver)?.templates : undefined;
    let r = withKey(await session.textOf(page.name), 'controls', templateControlsValue(controls));
    const write: { path: string; data: string | Uint8Array }[] = [];
    if ('text' in r && template && store?.encode && page.attachment) {
      const bytes = store.encode({ index: template.index, name: page.title, controls: [...controls] });
      write.push({ path: attachmentPath(page.name, page.attachment), data: bytes });
      r = withKey(r.text, 'hash', await pageHash(sha256, bytes));
    }
    if ('problem' in r) throw new Error(`${page.title}: ${r.problem}`);
    return { say: `${page.title} saved.`, write: [{ path: `${page.name}.md`, data: r.text }, ...write] };
  });
}
