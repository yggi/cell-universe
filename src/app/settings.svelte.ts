// The app's settings (decision 049): declared by providers, each with its default and where it is kept. Taste is read
// from the library's `settings.md` and written there with an Undo, the page made on the first change; what belongs to
// this machine is kept in this browser. A view asks `settings.get(key)` and follows.
import { readSettings, SETTINGS_PAGE, settingsOf, settingsPage, withSetting, type Setting, type SettingValue } from '../core';
import { declaredSettings } from './contrib';
import { editPage, undoTo } from './pages.svelte';
import { session } from './session.svelte';

const KEY = 'cell-universe.settings';

function load(): { [key: string]: SettingValue } {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

class Settings {
  private kept = $state<{ [key: string]: SettingValue }>(load());

  /** The library's settings page, when it has one. */
  get page() {
    return session.library?.pages.get(SETTINGS_PAGE);
  }

  /** What the library's page sets, read against the declared: values, what is set aside, keys unknown here. */
  readonly library = $derived.by(() => {
    const { set, problem } = settingsOf(this.page);
    const r = readSettings(declaredSettings(), 'library', set);
    return { ...r, problems: problem ? [{ key: 'settings', message: problem }, ...r.problems] : r.problems };
  });

  /** What this browser keeps. */
  readonly browser = $derived(readSettings(declaredSettings(), 'browser', this.kept));

  /** A setting's value now: where it is kept, else its default. */
  get(key: string): SettingValue {
    const s = declaredSettings().find((d) => d.key === key);
    if (!s) throw new Error(`no setting ${key}`);
    return (s.where === 'library' ? this.library.values[key] : this.browser.values[key]) ?? s.shape.default;
  }

  /** Whether a setting is at its default. */
  isDefault(key: string): boolean {
    const s = declaredSettings().find((d) => d.key === key);
    return !s || this.get(key) === s.shape.default;
  }

  /** A setting changed: in this browser at once, or written to the library's page with an Undo; `undefined` resets it. */
  async set(s: Setting, value: SettingValue | undefined): Promise<void> {
    if (s.where === 'browser') {
      const next = { ...this.kept };
      if (value === undefined || value === s.shape.default) delete next[s.key];
      else next[s.key] = value;
      this.kept = next;
      try {
        globalThis.localStorage?.setItem(KEY, JSON.stringify(next));
      } catch {
        // a private window or blocked storage: kept for this visit
      }
      return;
    }
    if (!session.library) return;
    const say = value === undefined || value === s.shape.default ? `${s.label}: back to its default.` : `${s.label}: ${shown(s, value)}.`;
    const page = this.page;
    if (page) {
      await editPage('Saving the setting…', page, (t) => withSetting(t, s, value), say);
      return;
    }
    if (value === undefined || value === s.shape.default) return;
    // the page made on the first change; its Undo leaves the page with nothing set, every setting at its default
    const made = settingsPage({ [s.key]: value });
    const empty = withSetting(made.data as string, s, undefined);
    await session.task(
      'Saving the setting…',
      async () => {
        await session.write([made]);
        session.status = `${say} Kept in the library's ${SETTINGS_PAGE}.md.`;
      },
      'text' in empty ? undoTo([{ path: made.path, data: empty.text }], say) : undefined,
    );
  }
}

/** A value as the person reads it. */
export function shown(s: Setting, v: SettingValue): string {
  const shape = s.shape;
  if (shape.type === 'choice') return shape.choices.find((c) => c.id === v)?.label ?? String(v);
  if (shape.type === 'switch') return v ? 'on' : 'off';
  return `${v}${shape.unit ? ` ${shape.unit}` : ''}`;
}

export const settings = new Settings();
