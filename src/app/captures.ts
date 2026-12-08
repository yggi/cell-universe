// A check's capture as a page of its owner (decision 110): a setup's routing map and a device's profile read from the
// library, and written as a file whose body the person may have added to is kept as they left it. A capture made before
// they were pages is still read from this browser until it is kept as one.
import {
  deviceProfileFrontmatter,
  profilePageName,
  readDeviceProfile,
  readRoutingMap,
  routingMapFrontmatter,
  routingPageName,
  writePage,
  type DeviceProfile,
  type KeptDeviceProfile,
  type KeptRoutingMap,
  type LibraryFile,
  type ProbeTap,
  type RoutingMap,
} from '../core';
import { session } from './session.svelte';
import { setups } from './setups.svelte';

/** A tap in words, from whichever list knows it: its device's title and its track. */
export const tapWords =
  (...lists: readonly (readonly ProbeTap[])[]) =>
  (id: string): string => {
    const t = lists.flat().find((x) => x.id === id);
    return t ? `${setups.title(t.device)} ${t.label}` : id;
  };

const BODY = {
  routing: 'What the probe heard when this setup was captured in Checks: where each device is heard, where each send returns. Verify compares against it.\n',
  profile: 'What the device probe found on this unit when it was captured in Checks. Verify compares against it.\n',
} as const;

/** The routing map kept on a setup's page beside it, if any. */
export const keptMap = (setup: string): KeptRoutingMap | undefined => {
  const p = session.library?.pages.get(routingPageName(setup));
  return p ? readRoutingMap(p.meta) : undefined;
};
/** The profile kept beside a device's page, if any. */
export const keptProfile = (device: string): KeptDeviceProfile | undefined => {
  const p = session.library?.pages.get(profilePageName(device));
  return p ? readDeviceProfile(p.meta) : undefined;
};

/** The file of a page written anew, the body it had kept. */
function file(name: string, frontmatter: Parameters<typeof writePage>[0]['frontmatter'], body: string): LibraryFile {
  const was = session.library?.pages.get(name);
  return { path: `${name}.md`, data: writePage({ frontmatter, body: was?.body ?? body }) };
}

export const mapFile = (o: {
  readonly setup: string;
  readonly title: string;
  readonly map: RoutingMap;
  readonly taps: readonly ProbeTap[];
  readonly captured: string;
}): LibraryFile => file(routingPageName(o.setup), routingMapFrontmatter(o), BODY.routing);

export const profileFile = (o: { readonly title: string; readonly profile: DeviceProfile; readonly taps: readonly ProbeTap[]; readonly captured: string }): LibraryFile =>
  file(profilePageName(o.profile.device), deviceProfileFrontmatter(o), BODY.profile);
