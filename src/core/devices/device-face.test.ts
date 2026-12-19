// The hub's face contract, version 1: what is wrong with a face, run over its vectors (copied with their `lifted` header).
import { describe, expect, it } from 'vitest';
import file from './face.vectors.json';
import lifted from './face.lifted.json';
import { faceProblems, type DeviceFace } from './device-face';

const faces = { ...(lifted.faces as unknown as Record<string, DeviceFace>), ...(file.faces as unknown as Record<string, DeviceFace>) };
const faceOf = (f: unknown) => (typeof f === 'string' ? faces[f]! : (f as DeviceFace));

describe('the face contract v1', () => {
  it('is the version the vectors are', () => expect([file.contract, file.version]).toEqual(['face', 1]));

  it('says what is wrong with each face as the vectors do', () => {
    const all = file.vectors.filter((v) => v.kind === 'problems');
    expect(all.length).toBe(12);
    for (const v of all) expect(faceProblems(faceOf(v.face)), String(v.name ?? v.face)).toEqual(v.problems);
  });
});
