import { describe, expect, it } from 'vitest';
import { BACKGROUND_COMMANDS, EDITOR_COMMANDS, RECORDER_COMMANDS, commandOfKey, keysOf, sliceOfNote } from './commands';

/** A key press as the window hears it, typed nowhere. */
const press = (key: string, o: { ctrlKey?: boolean; altKey?: boolean; target?: unknown } = {}) =>
  ({ key, ctrlKey: false, altKey: false, metaKey: false, target: null, ...o }) as unknown as KeyboardEvent;
const field = { closest: (s: string) => (s.includes('input') ? {} : null) };
const button = { closest: (s: string) => (s.includes('button') && !s.includes('input') ? {} : null) };

describe('commands by name (decisions 082, 092 and 093)', () => {
  it('finds the editor’s commands by their keys', () => {
    expect(commandOfKey(EDITOR_COMMANDS, press('c'))).toEqual({ id: 'chop' });
    expect(commandOfKey(EDITOR_COMMANDS, press('C'))).toEqual({ id: 'chop' });
    expect(commandOfKey(EDITOR_COMMANDS, press(' '))).toEqual({ id: 'play' });
    expect(commandOfKey(EDITOR_COMMANDS, press('3'))).toEqual({ id: 'slice', value: 2 });
    expect(commandOfKey(EDITOR_COMMANDS, press('Enter', { ctrlKey: true }))).toEqual({ id: 'new' });
    expect(commandOfKey(EDITOR_COMMANDS, press('c', { ctrlKey: true }))).toBeUndefined();
    expect(commandOfKey(EDITOR_COMMANDS, press('ArrowLeft'))).toBeUndefined();
  });

  it('finds the recorder’s, alternatives alike', () => {
    expect(commandOfKey(RECORDER_COMMANDS, press('a'))).toEqual({ id: 'arm' });
    expect(commandOfKey(RECORDER_COMMANDS, press('h'))).toEqual({ id: 'hear' });
    expect(commandOfKey(RECORDER_COMMANDS, press(' '))).toEqual({ id: 'hear' });
    expect(commandOfKey(RECORDER_COMMANDS, press('ArrowLeft'))).toEqual({ id: 'slice-prev' });
    expect(commandOfKey(RECORDER_COMMANDS, press(']'))).toEqual({ id: 'slice-next' });
    expect(commandOfKey(RECORDER_COMMANDS, press('9'))).toEqual({ id: 'slice', value: 8 });
    expect(commandOfKey(RECORDER_COMMANDS, press('Enter', { ctrlKey: true }))).toEqual({ id: 'keep' });
  });

  it('leaves a field’s typing, Space on a button and Alt alone', () => {
    expect(commandOfKey(RECORDER_COMMANDS, press('a', { target: field }))).toBeUndefined();
    expect(commandOfKey(RECORDER_COMMANDS, press(' ', { target: button }))).toBeUndefined();
    expect(commandOfKey(RECORDER_COMMANDS, press('a', { target: button }))).toEqual({ id: 'arm' });
    expect(commandOfKey(RECORDER_COMMANDS, press('a', { altKey: true }))).toBeUndefined();
  });

  it('binds each key once on a surface, and lists those it shows', () => {
    for (const list of [EDITOR_COMMANDS, RECORDER_COMMANDS, BACKGROUND_COMMANDS]) {
      const bound = list.flatMap((c) => c.bind ?? []);
      expect(new Set(bound).size).toBe(bound.length);
      expect(keysOf(list).length).toBe(list.filter((c) => c.keys).length);
    }
  });

  it('plays a slice from a pad’s note', () => {
    expect(sliceOfNote(36)).toBe(0);
    expect(sliceOfNote(40)).toBe(4);
    expect(sliceOfNote(30)).toBeUndefined();
  });
});
