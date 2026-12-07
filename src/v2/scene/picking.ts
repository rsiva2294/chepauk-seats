import type { Stadium, V2Seat } from '../seats';
import { DEG } from './geometry';

/** The seat in `sectionId` closest to a point on that section's slab, or null if the point is off the rows. */
export function seatAtPoint(stadium: Stadium, sectionId: string, p: { x: number; z: number }): V2Seat | null {
  const g = stadium.geom.get(sectionId);
  if (!g) return null;
  const r = Math.hypot(p.x, p.z);
  const ang = (((Math.atan2(p.x, -p.z) / DEG) % 360) + 360) % 360;
  const rowIdx = Math.round((r - g.r0) / g.depth);
  if (rowIdx < 0 || rowIdx >= g.rows) return null;
  const row = stadium.rowsBySection.get(sectionId)![rowIdx];
  let best: V2Seat | null = null;
  let bestD = 1.2;
  for (const s of row) {
    const d = Math.abs(((s.angleDeg - ang + 540) % 360) - 180);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}
