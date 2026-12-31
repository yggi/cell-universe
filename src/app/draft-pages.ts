// How each kind of a draft is kept on its page while that page isn't open (decision 211): read from the page and written to
// it as its editor would. Given to the drafts, which these read themselves.
import { mixOf, templateOfPage, type Audition, type BundlePage, type ItemPage, type Mix, type Recipe, type TemplateControl } from '../core';
import { performanceOf, type Performance } from '../core/perform/performance';
import { drafts, type PageWay } from './drafts.svelte';
import { overwriteRecipe } from './edits.svelte';
import { instrument } from './instrument.svelte';
import { keepAuditionOf, keptAudition } from './kept-audition';
import { setMix } from './multitrack.svelte';
import { updatePerformance } from './perform.svelte';
import { saveControls } from './template-controls';

const stage: PageWay = {
  saved: (p) => performanceOf(p.meta),
  write: (p, x) => updatePerformance(p, p.source && 'page' in p.source ? p.source.page : p.name, x as Performance),
};
const audition: PageWay = {
  saved: (p) => keptAudition(p) ?? {},
  write: (p, x) => keepAuditionOf('Keeping its audition…', p, x as Audition, `${p.title} opens with this audition now.`),
  anew: (p) => instrument.closed(p.name),
};

drafts.ways = {
  'its stage': stage,
  'its mix': { saved: (p) => mixOf(p as BundlePage), write: (p, x) => setMix(p as BundlePage, x as Mix) },
  'its audition': audition,
  'its recipe': { saved: (p) => (p as ItemPage).recipe, write: (p, x) => overwriteRecipe(p as ItemPage, x as Recipe) },
  'its controls': { saved: (p) => [...(templateOfPage(p.meta)?.controls ?? [])], write: (p, x) => saveControls(p as ItemPage, x as TemplateControl[]) },
};
