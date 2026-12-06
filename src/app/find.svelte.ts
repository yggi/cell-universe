// What the tree is narrowed to (decision 032, a folder since 033): words, kinds, a tag, a folder. Kept here so the bar's
// trail can narrow it to a folder it names.
import type { LibraryPage } from '../core';
import type { PageKind } from './kinds';

class Find {
  query = $state('');
  kinds = $state<PageKind[]>([]);
  tag = $state<string | null>(null);
  /** A folder's path: only the pages in it, or below it. */
  folder = $state<string | null>(null);

  get active(): boolean {
    return !!this.query.trim() || !!this.tag || !!this.folder || this.kinds.length > 0;
  }
  matches(p: LibraryPage): boolean {
    const q = this.query.trim().toLowerCase();
    return (
      (!this.kinds.length || this.kinds.includes(p.kind)) &&
      (!this.tag || p.tags.includes(this.tag)) &&
      (!this.folder || p.name.startsWith(`${this.folder}/`)) &&
      (!q || `${p.title} ${p.name} ${p.tags.join(' ')}`.toLowerCase().includes(q))
    );
  }
  clear(): void {
    this.query = '';
    this.kinds = [];
    this.tag = null;
    this.folder = null;
  }
}
export const find = new Find();
