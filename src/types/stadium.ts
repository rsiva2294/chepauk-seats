export type StandId = 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'KMK' | 'MCC';

export type TierKind = 'lower' | 'box' | 'upper';

export type MatchPresetId = 'match' | 'test_morning' | 'odi_afternoon' | 'ipl_afternoon' | 'ipl_night';

export type ViewPreference = 'purist' | 'square';

export type ColorMode = 'score' | 'sun' | 'tier';

export type SunExposureStatus = 'shaded' | 'partial_glare' | 'direct_sun' | 'night';

export interface TierSpec {
  tierKind: TierKind;
  label: string;
  rows: number;
  seatsPerRow: number;
  startRadiusM: number;
  rowDepthM: number;
  startHeightM: number;
  rowRiseM: number;
  gates: string[];
  hasRoofOverhang: boolean;
  /** Optional split wedges inside the stand (e.g., G Level 1 flanking the sightscreen) */
  splitSightscreenGapDeg?: number;
  /** Optional arc override when a tier covers only part of the stand (e.g., KMK Lower VIP wing) */
  startDeg?: number;
  endDeg?: number;
  /** Number of hospitality boxes if tierKind === 'box' */
  boxCount?: number;
  boxLabelPrefix?: string;
}

export interface StandDefinition {
  id: StandId;
  name: string;
  aliases: string[];
  endDescription: string;
  /** Start angle in degrees clockwise from True North (0=N, 90=E, 180=S, 270=W) */
  startDeg: number;
  /** End angle in degrees clockwise from True North (may wrap past 360 -> e.g. G: 346..374) */
  endDeg: number;
  isCKRebuilt: boolean;
  roofType: 'ptfe_quad' | 'pavilion_cantilever';
  roofInnerRadiusM: number;
  roofOuterRadiusM: number;
  roofHeightM: number;
  perimeterRoad: string;
  transitNote: string;
  wheelchairAccessible?: boolean;
  specialZones?: string[];
  tiers: Record<TierKind, TierSpec>;
  referenceVideos: { label: string; url: string }[];
  notes: string;
}

export interface GateMarker {
  gate: string;
  name?: string;
  angleDeg: number;
  radiusM: number;
  road: string;
  servesStands: string;
}

export interface SeatRecord {
  /** Global sequential index inside InstancedMesh */
  index: number;
  id: string;
  standId: StandId;
  tierKind: TierKind;
  tierLabel: string;
  rowIndex: number;
  rowLabel: string;
  seatNumber: number;
  /** Sub-bay or box number (e.g. Box 1..18) */
  boxNumber?: number;
  /** Compass angle in degrees clockwise from True North */
  angleDeg: number;
  /** Radial distance from pitch center (m) */
  radiusM: number;
  /** World 3D coordinates (meters; Y up, -Z North, +X East) */
  x: number;
  y: number;
  z: number;
  /** Eye-point height above pitch (meters) */
  eyeY: number;
  /** C-value sightline clearance in mm */
  cValueMm: number;
  isWheelchairZone: boolean;
  isMediaOrCameraZone: boolean;
  isHospitalityLawn?: boolean;
}

export interface SunVectorInfo {
  isNight: boolean;
  altitudeDeg: number;
  azimuthDeg: number;
  /** Unit vector pointing FROM stadium TOWARD sun in Three.js coords (Y up, -Z North, +X East) */
  dirX: number;
  dirY: number;
  dirZ: number;
  label: string;
}

export interface SeatScoreBreakdown {
  total: number;
  gradeLabel: string;
  pitchAngleDeg: number;
  distanceToPitchM: number;
  distanceToBoundaryM: number;
  elevationDeg: number;
  cValueMm: number;
  sunStatus: SunExposureStatus;
  sunPenalty: number;
  obstructPenalty: number;
  subScores: {
    angle: number;
    elevation: number;
    distance: number;
    comfort: number;
    cValue: number;
  };
  warnings: string[];
  highlights: string[];
}

export interface MatchPreset {
  id: MatchPresetId;
  label: string;
  shortLabel: string;
  format: string;
  istHour: number;
  dayOfYear: number;
  description: string;
}
