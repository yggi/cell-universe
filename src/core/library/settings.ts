/**
 * The app's settings (decision 050): each declared once, with its default and where it is kept. A setting about the
 * person's taste is kept in the library, in `settings.md`'s frontmatter under `settings:`, so it travels with the
 * library and its mirror and SilverBullet reads it; one about this machine is kept in the browser. Only what differs
 * from a default is written; a key the app doesn't know is kept as it is. Pure.
 */
import type { LibraryFile } from '../format/names';
import type { LibraryPage } from '../format/library';
import { readPage, writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { withKey } from './pages';

/** The page the library's settings are on. */
export const SETTINGS_PAGE = 'settings';
/** The frontmatter key they are under. */
export const SETTINGS_KEY = 'settings';

export type SettingValue = string | number | boolean;

export type SettingShape =
  | { readonly type: 'choice'; readonly choices: readonly { readonly id: string; readonly label: string }[]; readonly default: string }
  | { readonly type: 'number'; readonly min: number; readonly max: number; readonly step: number; readonly unit?: string; readonly default: number }
  | { readonly type: 'switch'; readonly default: boolean };

export interface Setting {
  /** Its key: a word, hyphenated (`editor-picture`), as written in `settings.md`. */
  readonly key: string;
  /** The group it is shown in, by the group's id. */
  readonly group: string;
  readonly label: string;
  readonly hint?: string;
  /** In the library (`settings.md`) or in this browser. */
  readonly where: 'library' | 'browser';
  readonly shape: SettingShape;
}

/** A setting's value as given, when it is one it may take; else undefined. */
export function checked(s: Setting, v: unknown): SettingValue | undefined {
  const shape = s.shape;
  if (shape.type === 'choice') return typeof v === 'string' && shape.choices.some((c) => c.id === v) ? v : undefined;
  if (shape.type === 'switch') return typeof v === 'boolean' ? v : undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < shape.min || v > shape.max) return undefined;
  return v;
}

/** What a setting may take, in words, for a problem. */
export function takes(s: Setting): string {
  const shape = s.shape;
  if (shape.type === 'choice') return `one of ${shape.choices.map((c) => c.id).join(', ')}`;
  if (shape.type === 'switch') return 'true or false';
  return `a number from ${shape.min} to ${shape.max}${shape.unit ? ` ${shape.unit}` : ''}`;
}

export interface SettingsRead {
  /** Each declared setting's value: the page's where it reads, else its default. */
  readonly values: { readonly [key: string]: SettingValue };
  /** What the page sets that is set aside, by line: a value a setting doesn't take. */
  readonly problems: readonly { readonly key: string; readonly line?: number; readonly message: string }[];
  /** Keys under `settings:` the app doesn't know: kept as written. */
  readonly unknown: readonly string[];
}

/** The values of the declared settings kept `where`, read from a map of what is set (the page's, or the browser's). */
export function readSettings(declared: readonly Setting[], where: Setting['where'], set: { readonly [key: string]: YamlValue } | undefined, line?: number): SettingsRead {
  const values: { [key: string]: SettingValue } = {};
  const problems: { key: string; line?: number; message: string }[] = [];
  const mine = declared.filter((s) => s.where === where);
  for (const s of mine) {
    const v = set?.[s.key];
    const ok = v === undefined ? undefined : checked(s, v);
    if (v !== undefined && ok === undefined)
      problems.push({ key: s.key, line, message: `${s.key} is ${JSON.stringify(v)}; it takes ${takes(s)}, so its default, ${JSON.stringify(s.shape.default)}, is used` });
    values[s.key] = ok ?? s.shape.default;
  }
  const unknown = Object.keys(set ?? {}).filter((k) => !declared.some((s) => s.key === k));
  return { values, problems, unknown };
}

/** The `settings:` map of the library's settings page, and the line it starts on; none when the page has none. */
export function settingsOf(page: LibraryPage | undefined): { readonly set?: { readonly [key: string]: YamlValue }; readonly line?: number; readonly problem?: string } {
  if (!page) return {};
  const v = page.meta[SETTINGS_KEY];
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v))
    return { problem: `${SETTINGS_KEY}: is a map of settings (\`a4: 442\`), not ${Array.isArray(v) ? 'a list' : 'a value'}; every setting is at its default` };
  return { set: v as { readonly [key: string]: YamlValue } };
}

/** The settings page as first written, with what is set: a note saying what it is. */
export function settingsPage(set: { readonly [key: string]: SettingValue }): LibraryFile {
  return {
    path: `${SETTINGS_PAGE}.md`,
    data: writePage({
      frontmatter: { title: 'Settings', tags: [], [SETTINGS_KEY]: { ...set } },
      body: '\nThe app’s settings kept with this library: only what differs from a default is written here. Change them in the app’s Settings, or here; a value a setting doesn’t take is set aside and said there.\n',
    }),
  };
}

/**
 * The settings page's text with one setting set, or taken out (`undefined`, or its default): the rest of `settings:`
 * kept in its order, keys the app doesn't know with it; `settings:` itself taken out when nothing is left in it.
 */
export function withSetting(text: string, s: Setting, value: SettingValue | undefined): { readonly text: string } | { readonly problem: string } {
  if (value !== undefined && checked(s, value) === undefined) return { problem: `${s.key} takes ${takes(s)}` };
  const page = readPage(text);
  if ('problems' in page) return { problem: `its frontmatter can't be read: ${page.problems[0]!.message}` };
  const was = page.frontmatter[SETTINGS_KEY];
  const map: { [key: string]: YamlValue } = was && typeof was === 'object' && !Array.isArray(was) ? { ...(was as { [key: string]: YamlValue }) } : {};
  if (value === undefined || value === s.shape.default) delete map[s.key];
  else map[s.key] = value;
  return withKey(text, SETTINGS_KEY, Object.keys(map).length ? map : undefined);
}
