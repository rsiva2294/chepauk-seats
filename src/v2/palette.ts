/**
 * Seat colours, in two clearly separate groups.
 *  - Chair colours (seat view and 3D look, cosmetic): the stands' own yellow and navy.
 *  - Data colours (bowl view heat-maps): they encode scores, sun and price, so they stay independent of any team theme.
 */
type Rgb = [number, number, number];

// Warmer than the CSK logo yellow (#F9CD05): the scene lighting washes that out to cream, and the drone
// footage shows the chairs as a golden yellow.
const CSK_YELLOW: Rgb = [0.98, 0.68, 0]; // #FAAD00
// The drone footage shows the 'blue' stands as a much darker navy than the logo blue.
const STAND_NAVY: Rgb = [0.075, 0.15, 0.34];
/**
 * Real chair colour per stand, read from the Mappls RealVerse 3D model of the ground (top-down view):
 * the north end (H, G, F), KMK and MCC Terrace are blue; the east (E, D, C) and west (K, J, I) stands are yellow.
 * A small per-seat shade variation stops the rows reading as flat paint.
 */
const STAND_CHAIR: Record<string, Rgb> = {
  H: STAND_NAVY,
  G: STAND_NAVY,
  F: STAND_NAVY,
  KMK: STAND_NAVY,
  E: CSK_YELLOW,
  D: CSK_YELLOW,
  C: CSK_YELLOW,
  MCC: STAND_NAVY,
  K: CSK_YELLOW,
  J: CSK_YELLOW,
  I: CSK_YELLOW,
};

// KMK's lower tier is a brighter cobalt than its navy upper tier (inauguration/BBL footage);
// North upper tiers (F/G/H) read as lighter teal-slate blue than their dark navy lower bowls;
// MCC-lower is the club lawn patio seating in front of the heritage veranda.
const KMK_LOWER: Rgb = [0.13, 0.26, 0.64];
const NORTH_UPPER: Rgb = [0.16, 0.34, 0.44];
const MCC_LAWN: Rgb = [0.68, 0.63, 0.52];

export function chairColor(sectionId: string, seatIndex: number): Rgb {
  let base: Rgb;
  if (sectionId === 'KMK-lower') base = KMK_LOWER;
  else if (sectionId === 'MCC-lower') base = MCC_LAWN;
  else if (sectionId === 'G-box' || sectionId === 'KMK-box')
    base = [0.5, 0.52, 0.54]; // grey hospitality chairs (TNCA drone footage)
  else if (sectionId === 'G-upper' || sectionId === 'H-upper' || sectionId === 'F-upper') base = NORTH_UPPER;
  else base = STAND_CHAIR[sectionId.split('-')[0]] ?? CSK_YELLOW;
  const shade = 0.88 + (((seatIndex * 2654435761) >>> 0) % 13) / 100;
  return [base[0] * shade, base[1] * shade, base[2] * shade];
}

export const OFF: Rgb = [0.07, 0.09, 0.13];
export const DIM: Rgb = [0.11, 0.17, 0.2];
export const SELECTED: Rgb = [1, 0.36, 0.38];
export const GOLD: Rgb = [1, 0.8, 0.18];

export function scoreColor(score: number): Rgb {
  const t = Math.min(1, Math.max(0, (score - 40) / 55));
  const lo: Rgb = [0.85, 0.36, 0.26];
  const hi: Rgb = [0.16, 0.8, 0.62];
  return [lo[0] + (hi[0] - lo[0]) * t, lo[1] + (hi[1] - lo[1]) * t, lo[2] + (hi[2] - lo[2]) * t];
}

export const SUN_COLORS: Rgb[] = [
  [0.4, 0.82, 0.7], // night
  [0.34, 0.62, 1], // shaded
  [0.95, 0.8, 0.38], // partial glare
  [1, 0.45, 0.22], // direct sun
];
