import { VENUE_META } from '../data/chepaukData';

const DEG2RAD = Math.PI / 180;

export function polarToWorld(radiusM: number, angleDeg: number, yM = 0) {
  const rad = angleDeg * DEG2RAD;
  return {
    x: radiusM * Math.sin(rad),
    y: yM,
    z: -radiusM * Math.cos(rad),
  };
}

export function rowIndexToLabel(rowIdx: number): string {
  if (rowIdx < 26) {
    return String.fromCharCode(65 + rowIdx);
  }
  const first = String.fromCharCode(65 + Math.floor(rowIdx / 26) - 1);
  const second = String.fromCharCode(65 + (rowIdx % 26));
  return `${first}${second}`;
}

/**
 * Computes SGSA C-value sightline clearance (mm) toward the 30-yard inner fielding circle
 * using the stand's physical riser/tread geometry so steep upper decks and hospitality boxes
 * are not artificially penalized by looking straight down at the perimeter rope.
 */
export function computeSeatCValueMm(radiusM: number, eyeY: number, rowRiseM: number, rowDepthM: number): number {
  const distToCircle = Math.max(12, radiusM - VENUE_META.innerCircleM);
  return Math.round(((distToCircle * (rowRiseM + eyeY)) / (distToCircle + rowDepthM) - eyeY) * 1000);
}
