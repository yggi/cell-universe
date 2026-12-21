import { describe, expect, it } from 'vitest';
import { CLEAR, LANE, labelAt, roundedPath, routeWires, type Box, type Point } from './route';
import * as layout from '../../core/setups/layout';

// two columns of devices and the computer: a at the top left, b under it, c in the middle, the computer at the right
const boxes: Box[] = [
  { id: 'a', x: 0, y: 0, w: 200, h: 100 },
  { id: 'b', x: 0, y: 150, w: 200, h: 100 },
  { id: 'c', x: 400, y: 60, w: 200, h: 120 },
  { id: 'pc', x: 800, y: 0, w: 200, h: 100 },
];
const inside = (p: Point, b: Box) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h;
/** Whether a run between two points passes through a box (not merely ending at its edge). */
const crosses = (p: Point, q: Point, b: Box) => {
  for (let t = 0.02; t < 0.98; t += 0.02) if (inside({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, b)) return true;
  return false;
};

describe("a setup's wires routed (cell-universe#282)", () => {
  const paths = routeWires(boxes, [
    { id: 'a>c', from: 'a', to: 'c', sx: 200, sy: 40, tx: 400, ty: 100 },
    { id: 'b>c', from: 'b', to: 'c', sx: 200, sy: 200, tx: 400, ty: 120 },
    { id: 'a>pc', from: 'a', to: 'pc', sx: 200, sy: 20, tx: 800, ty: 50 },
    { id: 'b>pc', from: 'b', to: 'pc', sx: 200, sy: 180, tx: 800, ty: 70 },
    { id: 'c>a', from: 'c', to: 'a', sx: 600, sy: 160, tx: 0, ty: 60 },
  ]);

  it('runs level and upright only, from its output to its input', () => {
    for (const [, ps] of paths) {
      for (let i = 1; i < ps.length; i++) expect(ps[i]!.x === ps[i - 1]!.x || ps[i]!.y === ps[i - 1]!.y).toBe(true);
    }
    expect(paths.get('a>c')![0]).toEqual({ x: 200, y: 40 });
    expect(paths.get('a>c')!.at(-1)).toEqual({ x: 400, y: 100 });
  });

  it('never passes behind a node', () => {
    for (const [id, ps] of paths) for (let i = 1; i < ps.length; i++) for (const b of boxes) expect(crosses(ps[i - 1]!, ps[i]!, b), `${id} through ${b.id}`).toBe(false);
  });

  it('gives each upright run in a gap a lane of its own, a lane apart, clear of the nodes', () => {
    const uprights = [...paths.values()].flatMap((ps) =>
      ps.slice(1).flatMap((p, i) => (p.x === ps[i]!.x && p.y !== ps[i]!.y ? [{ x: p.x, lo: Math.min(p.y, ps[i]!.y), hi: Math.max(p.y, ps[i]!.y) }] : [])),
    );
    const gap = uprights.filter((u) => u.x > 200 && u.x < 400);
    for (const u of gap) expect(u.x >= 200 + CLEAR && u.x <= 400 - CLEAR).toBe(true);
    for (let i = 0; i < gap.length; i++)
      for (let j = i + 1; j < gap.length; j++) {
        const [p, q] = [gap[i]!, gap[j]!];
        if (p.lo < q.hi && q.lo < p.hi) expect(Math.abs(p.x - q.x)).toBeGreaterThanOrEqual(LANE);
      }
  });

  it('goes round to an earlier column, entering from the left', () => {
    const back = paths.get('c>a')!;
    expect(back.at(-2)!.x).toBeLessThan(0);
    expect(back.at(-1)).toEqual({ x: 0, y: 60 });
  });

  it('draws rounded corners, and labels the longest level run', () => {
    expect(
      roundedPath([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ]),
    ).toBe('M 0 0 L 5 0 Q 10 0 10 5 L 10 10');
    expect(
      labelAt(
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 10, y: 50 },
          { x: 90, y: 50 },
        ],
        false,
      ),
    ).toEqual({ x: 50, y: 50 });
  });
});

describe('the kit’s lanes and a setup’s layout', () => {
  it('keep the same widths, so a setup’s gaps fit its wires’ lanes', () => {
    expect([LANE, CLEAR]).toEqual([layout.LANE, layout.CLEAR]);
  });
});
