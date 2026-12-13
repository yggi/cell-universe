// An instrument played from its page (decisions 123 and 125): whatever provider plays a page says what stands in the
// way, each line with its fixes, and once they hold, its keys, which auto-play an audition on it alone; one panel draws
// them for every instrument and names none. Its head's Hear is that auto-play; a score is given to it as a performance.
import { driverOf, isReady, toolsOf, type DevicePage, type LibraryPage } from '../../core';
import PlayPanel from '../PlayPanel.svelte';
import { isMidiScore, midiOf } from '../auditions.svelte';
import { dialogs } from '../dialogs.svelte';
import { instrument } from '../instrument.svelte';
import { keepPerformance } from '../perform.svelte';
import { playback } from '../playback.svelte';
import { route } from '../route.svelte';
import { session } from '../session.svelte';
import { playableOf } from './index';
import { action, block, type Provider } from './types';

/**
 * A score performed on an instrument (decision 125): a score picked, every part of it on this instrument (its knobs as
 * turned here), kept as that score's performance in this browser, and the score opened to play it, change it or keep it.
 */
async function useInPerformance(page: LibraryPage): Promise<void> {
  const voice = instrument.voiceOf(page);
  if (!voice) return;
  const names = await dialogs.pick({
    title: `Perform a score on ${page.title}`,
    body: `Every part of the score picked plays on ${page.title}; on its page each part can then go elsewhere, and the whole kept as a performance.`,
    fits: isMidiScore,
    confirm: 'Perform it',
  });
  const score = names?.[0] ? session.library?.pages.get(names[0]) : undefined;
  if (!score || !isMidiScore(score)) return;
  keepPerformance(score.name, instrument.performanceOn(page, voice, await midiOf(score)));
  route.go('scores', score.name);
}

const ready = (page: LibraryPage) => {
  const p = playableOf(page);
  return !!p?.voice && isReady(p.lines);
};

export const playProvider: Provider = {
  id: 'play',
  actions: [
    action({
      id: 'instrument-hear',
      on: 'page',
      remote: true,
      label: 'Hear',
      icon: 'play',
      hint: 'its keys auto-play what its panel names, on it alone',
      rank: 'primary',
      idle: true,
      when: (s) => ready(s.page) && !instrument.playing(s.page),
      run: (s) => instrument.hear(s.page),
    }),
    action({
      id: 'instrument-stop',
      on: 'page',
      remote: true,
      label: 'Stop',
      icon: 'stop',
      rank: 'primary',
      idle: true,
      when: (s) => instrument.playing(s.page),
      run: () => playback.stop(),
    }),
    action({
      id: 'use-in-performance',
      on: 'page',
      remote: true,
      label: 'Use in a performance',
      icon: 'compose',
      hint: 'a score picked, every part of it on this instrument',
      rank: 'more',
      idle: true,
      when: (s) => ready(s.page),
      run: (s) => useInPerformance(s.page),
    }),
  ],
  blocks: [
    block({
      id: 'play',
      on: 'page',
      order: 4,
      // (keys a layer gives stand on their own Use › Keys, decision 150, not over its overview)
      when: (s) => !!playableOf(s.page) && !(s.page.kind === 'device' && toolsOf(driverOf((s.page as DevicePage).driver)).some((t) => t.id === 'keys')),
      component: PlayPanel,
      props: (s) => ({ page: s.page }),
    }),
  ],
};
