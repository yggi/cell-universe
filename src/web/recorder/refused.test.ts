import { describe, expect, it } from 'vitest';
import { refusalOf, refusalText } from './refused';

describe('a refused microphone', () => {
  it("is told apart by Chromium's message and the permission's state", () => {
    expect(refusalOf('Permission denied by system', 'prompt')).toBe('system');
    expect(refusalOf('Permission denied', 'denied')).toBe('site');
    expect(refusalOf('Permission dismissed', 'prompt')).toBe('dismissed');
    expect(refusalOf('Permission dismissed', 'denied')).toBe('site'); // closed three times: blocked for a while
    expect(refusalOf('The request is not allowed', undefined)).toBe('site');
  });

  it('names the host whose setting it is, and where to allow it', () => {
    expect(refusalText('site', 'yggi.github.io')).toMatch(/blocked for yggi\.github\.io.*Site settings, Microphone, yggi\.github\.io/);
    expect(refusalText('system', 'yggi.github.io')).toMatch(/Apps, Chrome, Permissions/);
    expect(refusalText('dismissed', 'yggi.github.io')).toMatch(/Open the input again/);
  });
});
