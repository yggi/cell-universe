// A maker's file fetched on a click (decisions 087 and 091, cell-universe#81): straight into the library where the maker's
// server allows it (whatever was seen of it, since only this browser's own network says), else opened in a tab to be
// downloaded by hand, else the maker's page where it is listed. Nothing is fetched but on the person's click.

/** The file's bytes, else what was opened for it to be downloaded by hand: its own tab, the maker's page, or nothing. */
export async function fetchOrOpen(url: string, lookup?: string): Promise<{ bytes: Uint8Array } | { opened: 'file' | 'page' | 'none' }> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error(`${res.status}`);
    return { bytes: new Uint8Array(await res.arrayBuffer()) };
  } catch {
    // refused (the maker's server, a proxy, the network): the file opened to be downloaded, else the maker's page;
    // without `noopener`, whose window.open answers null either way: whether it opened is the question
    const tab = window.open(url, '_blank');
    if (tab) tab.opener = null;
    if (tab) return { opened: 'file' };
    if (lookup) window.open(lookup, '_blank');
    return { opened: lookup ? 'page' : 'none' };
  }
}

/** What to say when a file was opened to be downloaded by hand. */
export function openedWords(title: string, url: string, opened: 'file' | 'page' | 'none'): string {
  return opened === 'file'
    ? `${title} could not be fetched here: download it in the tab just opened, then choose the file.`
    : opened === 'page'
      ? `${title} would not open: look for it on its maker's page, then choose the downloaded file.`
      : `${title} could not be fetched or opened: ${url}`;
}

/** The file a person chose, read, the input emptied for the next. */
export async function chosen(input: HTMLInputElement): Promise<{ bytes: Uint8Array; name: string } | null> {
  const file = input.files?.[0];
  input.value = '';
  return file ? { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name } : null;
}
