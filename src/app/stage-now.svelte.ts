// What plays now, as its stage drew it (decision 201): the play that plays (one at a time) says its tree while it
// plays, kept after its page is closed till it stops or another plays; the current setup's stage joins it to its live
// parts (`stageNowOf`).
import type { StageNeed, StagePlaying } from '../core';
import { untrack } from 'svelte';
import { playback } from './playback.svelte';

class StagesNow {
  #said = $state.raw<StagePlaying | undefined>();

  say(s: StagePlaying): void {
    this.#said = s;
  }

  /** What each play's stage needs of a setup, as its stage last read it, by its page (decision 201): for a layer's page, never written. */
  needs = $state.raw<Readonly<Record<string, readonly StageNeed[]>>>({});

  sayNeeds(page: string, needs: readonly StageNeed[]): void {
    untrack(() => {
      if (JSON.stringify(this.needs[page]) !== JSON.stringify(needs)) this.needs = { ...this.needs, [page]: needs };
    });
  }

  /** The stage playing now, where its play is what plays. */
  get playing(): StagePlaying | undefined {
    const s = this.#said;
    return s && playback.playing(s.key) ? s : undefined;
  }
}

export const stagesNow = new StagesNow();
