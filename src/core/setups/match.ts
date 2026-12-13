/**
 * Which setups match what is plugged in now: the current setup, drawn from the devices online, stands first among them
 * as a setup page of its own (as this computer stands first among the devices, decision 167); each saved setup then
 * matches where every device it names is here, partly where some are, and not where none is. Pure: what is online comes
 * in, a verdict and the devices each way go out.
 */

import { isHost, type DevicePage, type Route, type SetupAbsence, type SetupPage } from '../format/library';
import { currentSetup } from './setup';

/** The current setup's name: an address, never a file (`#/setups/now`), as `computer` is this computer's. */
export const NOW = 'now';

/** The current setup's title, as the tree and the table of setups name it. */
export const NOW_TITLE = 'Plugged in now';

/** Whether a page's name is the current setup's. */
export const isNow = (name: string | undefined): boolean => name === NOW;

/**
 * How a setup stands against what is plugged in: the current one; every device here; some; something it says must be
 * absent is there (decision 168); none.
 */
export type Match = 'now' | 'matches' | 'partly' | 'against' | 'away';

/** A setup against what is plugged in now: its verdict, and its devices here and away, by page name. */
export interface SetupMatch {
  readonly match: Match;
  readonly here: readonly string[];
  readonly away: readonly string[];
  /** What it says must be absent and is there (decision 168): its absences, by `absenceKey`. */
  readonly against: readonly SetupAbsence[];
}

/** The order setups are listed in: the current one first, then those that match, then partly, then the rest. */
export const MATCH_ORDER: readonly Match[] = ['now', 'matches', 'partly', 'against', 'away'];

/** A match in words, as a cell of a table says it. */
export const MATCH_WORDS: Readonly<Record<Match, string>> = { now: 'plugged in now', matches: 'matches', partly: 'partly here', against: 'something in the way', away: 'not here' };

/** The current setup as a setup page the app draws (never kept as it is): the devices online, their USB wires derived. */
export function nowPage(online: readonly DevicePage[], more: Partial<Pick<SetupPage, 'clock' | 'patch'>> = {}): SetupPage {
  return { kind: 'setup', name: NOW, title: NOW_TITLE, tags: [], meta: {}, body: '', ...currentSetup(online), ...more };
}

/**
 * How a setup stands against what is online: the current one is `now`; a setup naming no device matches nothing here.
 * An absence it names that is there (a device online, a route `heard`) stands against it, however many of its devices
 * are here (decision 168).
 */
export function matchOf(
  setup: Pick<SetupPage, 'name' | 'devices' | 'absent'>,
  online: (device: string) => boolean,
  heard: (route: Pick<Route, 'from' | 'to' | 'signal'>) => boolean = () => false,
): SetupMatch {
  const named = setup.devices.filter((d) => !isHost(d));
  const here = named.filter(online);
  const away = named.filter((d) => !online(d));
  const against = (setup.absent ?? []).filter((a) => ('device' in a ? online(a.device) : heard(a.route)));
  if (isNow(setup.name)) return { match: 'now', here, away, against: [] };
  const match: Match = against.length && here.length ? 'against' : named.length && !away.length ? 'matches' : here.length ? 'partly' : 'away';
  return { match, here, away, against };
}

/** Setups in the order they are listed: by their match (`MATCH_ORDER`), then by title. */
export function byMatch<T extends Pick<SetupPage, 'name' | 'devices' | 'title' | 'absent'>>(
  setups: readonly T[],
  online: (device: string) => boolean,
  heard?: (route: Pick<Route, 'from' | 'to' | 'signal'>) => boolean,
): T[] {
  const rank = (s: T) => MATCH_ORDER.indexOf(matchOf(s, online, heard).match);
  return [...setups].sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
}
