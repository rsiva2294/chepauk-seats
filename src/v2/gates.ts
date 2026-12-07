import { STADIUM_GATES } from '../data/chepaukData';
import type { GateMarker } from '../types/stadium';

/** Angular distance between two bearings, 0..180. */
function angDist(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

/** Entry gate closest (by bearing around the ground) to a seat. Gate positions are venue data, not match data. */
export function nearestGate(angleDeg: number): GateMarker {
  let best = STADIUM_GATES[0];
  for (const g of STADIUM_GATES) if (angDist(g.angleDeg, angleDeg) < angDist(best.angleDeg, angleDeg)) best = g;
  return best;
}
