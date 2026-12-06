// Every provider, and the questions the shell asks of them (decision 034): the actions for a subject, in a view's head
// and in the palette; the sections of the context. A new provider is one line here.
import { route } from '../route.svelte';
import { deviceProvider } from './devices';
import { features } from './features';
import { library } from './library';
import { page } from './page';
import { sections } from './sections';
import { tags } from './tags';
import type { AnyAction, AnySection, Rank, Subject } from './types';

export const PROVIDERS = [library, page, deviceProvider, tags, features, sections];

const ACTIONS: readonly AnyAction[] = PROVIDERS.flatMap((p) => p.actions ?? []);
const SECTIONS: readonly AnySection[] = PROVIDERS.flatMap((p) => p.sections ?? []);
const RANK: Record<Rank, number> = { primary: 0, shown: 1, more: 2 };

/** Whether a declaration answers a subject: the same type, in its views if it names any, and its own `when`. */
function fits(d: AnyAction | AnySection, s: Subject): boolean {
  const view = s.type === 'view' ? s.view : route.view;
  // a library action stands in the heads of the views it names; one that names none is the palette's only
  if (d.on === 'library') return !!d.views?.includes(view) && (!d.when || (d.when as (s: Subject) => boolean)(s));
  if (d.on !== s.type) return false;
  if (d.views && !d.views.includes(view)) return false;
  return !d.when || (d.when as (s: Subject) => boolean)(s);
}

/** The actions for where the person is: the subject's own, or for a view the library's offered in it; by rank. */
export function actionsHere(s: Subject): AnyAction[] {
  const own = ACTIONS.filter((a) => (s.type === 'view' ? a.on === 'view' || a.on === 'library' : a.on === s.type) && fits(a, s));
  return own.sort((a, b) => RANK[a.rank ?? 'shown'] - RANK[b.rank ?? 'shown']);
}

/** Everything the palette offers: what is here, then every library action wherever offered. */
export function actionsAnywhere(s: Subject): AnyAction[] {
  const near = actionsHere(s);
  const lib = ACTIONS.filter((a) => a.on === 'library' && !near.includes(a) && (!a.when || (a.when as (s: Subject) => boolean)({ type: 'library' })));
  return [...near, ...lib];
}

/** The context's sections for where the person is, in order. */
export function sectionsHere(s: Subject): AnySection[] {
  return SECTIONS.filter((d) => fits(d, s)).sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
}

export type { AnyAction, AnySection, Subject };
