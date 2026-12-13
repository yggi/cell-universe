// A device's tools wherever it is drawn (decision 146, cell-universe#113): each tool of its page (a block of its Do side)
// by its label, icon and address, for a card's head and a pill; and the address each tool of its driver has, for the
// parts of its look that open one.
import type { DevicePage } from '../../core';
import { activitiesHere, addressOf, type Activity } from '../contrib';
import { tierHref } from '../route.svelte';

export interface ToolLink {
  readonly id: string;
  readonly label: string;
  readonly icon?: Activity['icon'];
  readonly href: string;
  /** Its tier (decision 156): when it is safe to use. */
  readonly group: Activity['group'];
}

/** Its page's tools, in their groups' order: Use first. */
export function toolLinks(page: DevicePage): ToolLink[] {
  const s = { type: 'page' as const, page };
  return activitiesHere(s)
    .filter((a) => a.block)
    .map((a) => ({ id: a.id, label: a.label, ...(a.icon ? { icon: a.icon } : {}), href: tierHref(page, addressOf(s, a)), group: a.group }));
}

/** Where each tool its driver declares is, by the tool's id: what a part of its look opens. */
export function toolHrefs(page: DevicePage): Readonly<Record<string, string>> {
  const s = { type: 'page' as const, page };
  return Object.fromEntries(activitiesHere(s).flatMap((a) => (a.block && a.tool ? [[a.tool, tierHref(page, addressOf(s, a))] as const] : [])));
}
