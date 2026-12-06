import { describe, expect, it } from 'vitest';
import { readEntry } from '../format/library';
import { readSettings, settingsOf, settingsPage, withSetting, type Setting } from './settings';

const A4: Setting = { key: 'a4', group: 'tuner', label: 'A4', where: 'library', shape: { type: 'number', min: 415, max: 466, step: 1, unit: 'Hz', default: 440 } };
const LOOK: Setting = {
  key: 'look',
  group: 'pictures',
  label: 'Look',
  where: 'library',
  shape: { type: 'choice', choices: ['auto', 'flat', 'phosphor'].map((id) => ({ id, label: id })), default: 'auto' },
};
const THEME: Setting = { key: 'light', group: 'app', label: 'Light', where: 'browser', shape: { type: 'switch', default: false } };
const ALL = [A4, LOOK, THEME];

describe('the settings (decision 049)', () => {
  it('reads what is set and keeps the default for the rest, a value it does not take set aside and said', () => {
    const r = readSettings(ALL, 'library', { a4: 442, look: 'neon', mine: 1 }, 4);
    expect(r.values).toEqual({ a4: 442, look: 'auto' });
    expect(r.problems).toEqual([{ key: 'look', line: 4, message: 'look is "neon"; it takes one of auto, flat, phosphor, so its default, "auto", is used' }]);
    expect(r.unknown).toEqual(['mine']);
    expect(readSettings(ALL, 'browser', undefined).values).toEqual({ light: false });
  });

  it('writes the page with what differs from a default, then one setting at a time, keeping what it does not know', () => {
    const first = settingsPage({ a4: 442 }).data as string;
    expect(first).toContain('settings:\n  a4: 442\n');
    const hand = first.replace('  a4: 442\n', '  a4: 442\n  mine: kept\n');
    const looked = withSetting(hand, LOOK, 'phosphor');
    expect('text' in looked && looked.text).toContain('  a4: 442\n  mine: kept\n  look: phosphor\n');
    const reset = withSetting((looked as { text: string }).text, A4, 440);
    expect('text' in reset && reset.text).not.toContain('a4');
    expect(withSetting(first, A4, 500)).toEqual({ problem: 'a4 takes a number from 415 to 466 Hz' });
    const page = readEntry('settings', (reset as { text: string }).text);
    expect('problems' in page ? page : settingsOf(page.page).set).toEqual({ mine: 'kept', look: 'phosphor' });
  });

  it('takes `settings:` out when nothing is left in it, and says when it is not a map', () => {
    const only = settingsPage({ a4: 442 }).data as string;
    const r = withSetting(only, A4, undefined);
    expect('text' in r && r.text).not.toContain('settings:');
    const page = readEntry('settings', '---\ntitle: Settings\nsettings: 3\n---\n');
    expect('problems' in page ? page : settingsOf(page.page).problem).toMatch(/is a map of settings/);
  });
});
