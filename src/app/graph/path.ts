// A wire's path on a graph, the setup's or the stage's (decision 189): its routed corners (core's `routeWires`) where it
// has them, its ends moved to where its handles are drawn and its first and last runs level with them; else a curve.
import { getBezierPath, type Position } from '@xyflow/svelte';
import { labelAt, roundedPath, type Point } from '../../core';

export interface Ends {
  readonly sourceX: number;
  readonly sourceY: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly sourcePosition: Position;
  readonly targetPosition: Position;
}

/** The path's `d`, and where a label sits on it. */
export function wirePath(e: Ends, points: readonly Point[] | undefined, curvature = 0.3): [string, number, number] {
  if (!points || points.length < 2) {
    const [d, x, y] = getBezierPath({ ...e, curvature });
    return [d, x, y];
  }
  const pts = points.map((x) => ({ ...x }));
  pts[0] = { x: e.sourceX, y: e.sourceY };
  pts[1] = { ...pts[1]!, y: e.sourceY };
  pts[pts.length - 1] = { x: e.targetX, y: e.targetY };
  pts[pts.length - 2] = { ...pts[pts.length - 2]!, y: e.targetY };
  const at = labelAt(pts, false);
  return [roundedPath(pts), at.x, at.y];
}
