// The pages whose play is changed here and not kept (decision 185 step 8): a stage on a score's, an instrument's or a
// processor's page differing from what the page starts it as, marked on the stage and on the page's row in the tree.
// For this visit alone: nothing of it is kept.

class Unsaved {
  of = $state<Record<string, true>>({});

  say(page: string, changed: boolean): void {
    if (changed === !!this.of[page]) return;
    if (changed) this.of = { ...this.of, [page]: true };
    else {
      const { [page]: _, ...rest } = this.of;
      this.of = rest;
    }
  }
}

export const unsaved = new Unsaved();
