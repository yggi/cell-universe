// A device's knobs kept as a preset (decision 145), from its page's Keep as preset and before a program change loads
// over them (decision 153): what its state knows of the parts given, kept as a page under `processors/presets/`, a title
// no page there has; a setup loads it after the program its slot recalls (decision 074).
import { DEVICE_PRESET_TAG, devicePresetFrontmatter, freeName, freeTitle, presetOfState, recalledWords, slug, writePage, type DevicePage } from '../../core';
import { keep } from '../changes.svelte';
import { now, session } from '../session.svelte';
import { parametersOf, states } from '../states.svelte';

export const PRESETS_FOLDER = 'processors/presets/';

/** How many values of the parts given a preset kept now would hold. */
export const knownOn = (page: DevicePage, parts: readonly string[]): number => Object.keys(presetOfState(states.of(page), parametersOf(page), parts)).length;

/** The known values of the parts given kept as a preset page, titled as given (else after the device); its name, or none when nothing is known. */
export async function keepPreset(page: DevicePage, parts: readonly string[], title = ''): Promise<string | undefined> {
  const parameters = parametersOf(page);
  const known = states.of(page);
  const values = presetOfState(known, parameters, parts);
  const count = Object.keys(values).length;
  if (!count) return undefined;
  const name = freeTitle(title.trim() || `${page.title} preset`, PRESETS_FOLDER, session.library?.pages.values() ?? []);
  const on = recalledWords(known, parameters, parts);
  let at: string | undefined;
  await session.task('Keeping a preset…', async () => {
    at = freeName(`${PRESETS_FOLDER}${slug(name, 'preset')}`, (n) => !!session.library?.pages.has(n));
    const body = `\nWhat [[${page.name}]]'s ${count} known controls were set to${on.length ? `, on ${on.join(', ')}` : ''}: a setup loads it after the program its slot recalls.\n`;
    await keep({
      say: `Kept ${count} control${count === 1 ? '' : 's'} as ${name}.`,
      creates: [`${at}.md`],
      write: [
        {
          path: `${at}.md`,
          data: writePage({
            frontmatter: devicePresetFrontmatter({
              title: name,
              added: now(),
              driver: page.driver,
              device: page.name,
              values,
              tags: [DEVICE_PRESET_TAG, page.driver],
              layered: session.layered,
            }),
            body,
          }),
        },
      ],
    });
  });
  return at;
}
