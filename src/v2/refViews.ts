/**
 * Per-section camera presets tuned against the District reference photos.
 * rowFrac/angFrac pick the seat the photo was most plausibly taken from (0..1 across rows / along the row),
 * fov/pitch frame it the way the photo is framed. yaw is relative to the pitch-facing default.
 */
export interface RefView {
  rowFrac: number;
  angFrac: number;
  fov: number;
  pitch: number;
  yaw: number;
}

const LOWER: RefView = { rowFrac: 0.4, angFrac: 0.5, fov: 56, pitch: -0.12, yaw: 0 };
const UPPER: RefView = { rowFrac: 0.7, angFrac: 0.5, fov: 62, pitch: -0.04, yaw: 0 };

export const REF_VIEWS: Record<string, RefView> = {
  'C-lower': { ...LOWER },
  'D-lower': { ...LOWER },
  'E-lower': { ...LOWER },
  'F-lower': { ...LOWER, rowFrac: 0.55, fov: 56, pitch: -0.06 },
  'I-lower': { ...LOWER },
  'J-lower': { ...LOWER },
  'K-lower': { ...LOWER },
  'KMK-lower': { ...LOWER }, // no District photo; framed like the other lower stands
  'C-upper': { ...UPPER },
  'D-upper': { ...UPPER },
  'E-upper': { ...UPPER },
  'I-upper': { ...UPPER, rowFrac: 0.5, fov: 54, pitch: -0.05 },
  'J-upper': { ...UPPER, rowFrac: 0.5, fov: 54, pitch: -0.05 },
  // photo is taken from the stand's end, looking diagonally across the field
  'K-upper': { ...UPPER, angFrac: 0.3, fov: 58, yaw: 0.1, pitch: -0.06 },
  // No District photo exists for these stands: estimated from the neighbouring stands' framing, not verified.
  'F-upper': { ...UPPER },
  'G-upper': { ...UPPER },
  'H-upper': { ...UPPER },
  'KMK-upper': { ...UPPER, rowFrac: 0.5, fov: 56, pitch: -0.08 },
};
