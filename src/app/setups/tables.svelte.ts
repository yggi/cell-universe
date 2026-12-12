// What a setup's tables (decision 152) read of the app: its graph, what is plugged in now, each wire's state from the
// checks of this session, and the routes a check found that its page lacks. One place, so the Overview's cards and
// each sub-page say the same.
import { isHost, stateOf, type SetupPage, type Wire, type WireState } from '../../core';
import { checks } from '../checks.svelte';
import { devices } from '../devices.svelte';
import { setups } from '../setups.svelte';

/** A setup's page as its tables see it now. */
export function tableState(page: SetupPage) {
  void [devices.found, devices.audio, setups.checks];
  const scope = { setup: page, page };
  const found = checks.found(scope);
  const graph = setups.graph(page);
  const shown = found.length ? setups.graph({ ...page, routes: [...page.routes, ...found] }) : graph;
  const foundKeys = new Set(shown.wires.filter((w) => w.route && found.includes(w.route)).map((w) => w.key));
  const plugged = setups.plugged();
  const online = (n: string) => isHost(n) || plugged.midi(n) || plugged.audioIn(n) || plugged.audioOut(n);
  const wireState = (w: Wire): WireState => stateOf(w, plugged, setups.checks[w.key]);
  return { scope, found, graph, shown, foundKeys, online, wireState };
}

/** Whether a jack of the setup is used in one of several modes, so it has Settings › Modes. */
export const hasModes = (page: SetupPage): boolean => setups.graph(page).nodes.some((n) => n.jacks.some((j) => j.modes.length > 1));
