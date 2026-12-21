// What changes on the stage's graph as it plays, reaching its nodes by context (decision 189): each part's meter.
export const GRAPH_LIVE = Symbol('stage graph live');
export interface GraphLive {
  /** Each part's level as it plays, a share of its meter, by id. */
  levels: Readonly<Record<string, number>>;
}
