// What plays now, as its stage drew it (decision 201): the play that plays (one at a time) says its tree while it
// plays, kept after its page is closed till it stops or another plays; the current setup's stage joins it to its live
// parts (`stageNowOf`).
import type { StagePlaying } from '../core';
import { playback } from './playback.svelte';

class StagesNow {
  #said = $state.raw<StagePlaying | undefined>();

  say(s: StagePlaying): void {
    this.#said = s;
  }

  /** The stage playing now, where its play is what plays. */
  get playing(): StagePlaying | undefined {
    const s = this.#said;
    return s && playback.playing(s.key) ? s : undefined;
  }
}

export const stagesNow = new StagesNow();
