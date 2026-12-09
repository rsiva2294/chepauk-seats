import { GIANT_SCOREBOARD, STAND_DEFINITIONS, VENUE_META } from '../data/chepaukData';
import type { MatchPreset, SeatRecord, SeatScoreBreakdown, SunVectorInfo, ViewPreference } from '../types/stadium';
import { evaluateSeatSunExposure } from './solar';

const RAD2DEG = 180 / Math.PI;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function gradeLabelForScore(score: number): string {
  if (score >= 88) return 'Prime View';
  if (score >= 76) return 'Great Seat';
  if (score >= 62) return 'Good View';
  if (score >= 46) return 'Okay / Compromised';
  return 'Obstructed / Harsh Sun';
}

/**
 * Implements the Chepauk Cricket Seat-Quality Scoring Formula:
 * Score(s, t) = clamp(0.30*S_angle + 0.25*S_elev + 0.20*S_dist + 0.15*S_comfort + 0.10*S_cval - P_obstruct - P_glare, 0, 100)
 */
export function scoreSeat(
  seat: SeatRecord,
  preset: MatchPreset,
  sun: SunVectorInfo,
  preference: ViewPreference,
): SeatScoreBreakdown {
  const stand = STAND_DEFINITIONS[seat.standId];

  // Acute horizontal angle alpha in [0°, 90°] relative to North-South pitch axis
  const normDeg = ((seat.angleDeg % 360) + 360) % 360;
  const distFromNorth = Math.min(normDeg, 360 - normDeg);
  const distFromSouth = Math.abs(normDeg - 180);
  const alphaDeg = Math.min(distFromNorth, distFromSouth);

  // 1. Pitch Viewing Angle S_angle (weight 0.30)
  let sAngle: number;
  if (preference === 'purist') {
    sAngle = clamp(100 - 0.55 * alphaDeg, 0, 100);
  } else {
    // Boundary / Square-Hit mode peaks around 55°-85°
    const diffFromSquare = Math.abs(alphaDeg - 70);
    sAngle = clamp(100 - 0.85 * diffFromSquare, 35, 100);
  }

  // 2. Elevation & Vertical Viewing Inclination S_elev (weight 0.25)
  const horizontalDist = Math.hypot(seat.x, seat.z);
  const elevationDeg = Math.atan2(seat.eyeY, horizontalDist) * RAD2DEG;
  let sElev: number;
  // The ideal band starts at the height of the hospitality boxes (about 5.5° down to the pitch)
  if (elevationDeg >= 5.5 && elevationDeg <= 26) {
    sElev = 100;
  } else if (elevationDeg < 5.5) {
    sElev = clamp(45 + ((elevationDeg - 2) / 3.5) * 55, 25, 100);
  } else {
    // Steepness dropoff toward 34°+
    sElev = clamp(100 - (elevationDeg - 26) * 4.5, 40, 100);
  }

  // 3. Viewing Distance S_dist (weight 0.20)
  const distanceToPitchM = Math.hypot(seat.x, seat.eyeY, seat.z);
  const distanceToBoundaryM = Math.max(1.5, horizontalDist - VENUE_META.boundarySquareM);
  let sDist: number;
  if (distanceToPitchM <= 85) {
    sDist = 100;
  } else if (distanceToPitchM <= 125) {
    sDist = 100 - ((distanceToPitchM - 85) / 40) * 45;
  } else {
    sDist = clamp(55 - ((distanceToPitchM - 125) / 35) * 55, 0, 55);
  }

  // 4. Thermal, Breeze & Legroom Comfort S_comfort (weight 0.15)
  let sComfort = 70;
  if (seat.tierKind === 'box') {
    sComfort = 96; // A/C Hospitality Box with padded seating & private lounge
  } else if (seat.isHospitalityLawn) {
    sComfort = sun.isNight ? 88 : 80; // Free-seating hospitality lawn & lounge access
  } else if (seat.tierKind === 'upper') {
    sComfort += 15; // Sea-breeze wind gap benefit
  } else if (!sun.isNight) {
    sComfort -= 10; // Lower-tier daytime humidity pocket
  }
  if (seat.standId === 'KMK' && seat.tierKind === 'upper') {
    sComfort -= 15; // KMK Terrace cramped legroom warning
  }
  sComfort = clamp(sComfort, 0, 100);

  // 5. Sightline C-Value Clearance S_cval (weight 0.10)
  const sCval = clamp(((seat.cValueMm - 60) / 60) * 100, 0, 100);

  // Chepauk-specific Obstruction Penalties
  let obstructPenalty = 0;
  const warnings: string[] = [];
  const highlights: string[] = [];

  if (stand.isCKRebuilt && seat.tierKind === 'lower' && seat.rowIndex <= 9 && !seat.isHospitalityLawn) {
    // Lower Rows A–J perimeter metal grill obstruction
    const grillPenalty = seat.rowIndex <= 2 ? 35 : seat.rowIndex <= 5 ? 30 : 25;
    obstructPenalty += grillPenalty;
    warnings.push(`Row ${seat.rowLabel} is inside Lower A–J perimeter metal grill zone (-${grillPenalty} pts)`);
  } else if (stand.isCKRebuilt && seat.tierKind === 'upper' && seat.rowIndex <= 2) {
    // Upper Rows A–C front safety railing intrusion
    obstructPenalty += 15;
    warnings.push(`Row ${seat.rowLabel} is in Upper A–C safety railing zone (-15 pts)`);
  }

  if (seat.standId === 'G' && seat.tierKind === 'lower') {
    obstructPenalty += 22;
    warnings.push('G Level 1 sits next to the North sightscreen split (-22 pts)');
  }

  if (seat.standId === 'G' && seat.isMediaOrCameraZone) {
    obstructPenalty += 30;
    warnings.push('Broadcast camera shed directly affects G Upper center front-mid rows (-30 pts)');
  }

  if (seat.standId === 'J' && seat.tierKind === 'upper') {
    obstructPenalty += 8;
    warnings.push(`Giant video scoreboard (${GIANT_SCOREBOARD.angleDeg}° NNE) is hidden from J Upper (-8 pts)`);
  }

  if (seat.standId === 'KMK' && seat.tierKind === 'upper') {
    warnings.push('Fan advisory: KMK Terrace has tighter knee-to-back legroom');
  }

  if (seat.isWheelchairZone) {
    highlights.push('Dedicated Differently Abled / Wheelchair accessible bay in I Lower');
  }

  // Dynamic Sun & Glare Penalty
  const sunEval = evaluateSeatSunExposure(seat, stand, sun);
  let sunPenalty = 0;
  if (sunEval.status === 'direct_sun') {
    sunPenalty = 25;
    if (sunEval.glareAngleDeg < 38) {
      sunPenalty += 10;
      warnings.push(
        `Direct sun & ${Math.round(sunEval.glareAngleDeg)}° sightline glare at ${preset.shortLabel} (-35 pts)`,
      );
    } else {
      warnings.push(`Unshaded direct sun exposure at ${preset.shortLabel} (-25 pts)`);
    }
  } else if (sunEval.status === 'partial_glare') {
    sunPenalty = 12;
    warnings.push(`Seat shaded, but low sun angle causes partial glare (-12 pts)`);
  } else if (sunEval.status === 'shaded') {
    highlights.push(`In shade during ${preset.shortLabel}`);
  } else {
    highlights.push('Evening match under 4 LED floodlight towers (zero sun glare)');
  }

  // Helpful Chepauk highlights
  if (alphaDeg <= 22) {
    highlights.push('Straight bowler’s-arm perspective down the 22-yard pitch');
  } else if (alphaDeg >= 68) {
    highlights.push('Square of the wicket — great for cut/pull shots & boundary fielding');
  } else {
    highlights.push('Balanced diagonal view of pitch & outfield');
  }

  if (seat.tierKind === 'box') {
    highlights.push('Air-conditioned Hospitality Box with padded seating');
  } else if (seat.isHospitalityLawn) {
    highlights.push('Hospitality Lawn · free-seating turf & lounge access');
  } else if (seat.tierKind === 'upper' && seat.standId !== 'KMK') {
    highlights.push('Elevated angle with Bay of Bengal sea-breeze airflow');
  }

  if (seat.standId === 'KMK' && seat.tierKind === 'lower') {
    highlights.push('Directly above Home & Away dugouts · top-rated washrooms');
  }

  const rawTotal =
    0.3 * sAngle + 0.25 * sElev + 0.2 * sDist + 0.15 * sComfort + 0.1 * sCval - obstructPenalty - sunPenalty;

  const total = Math.round(clamp(rawTotal, 0, 100));

  return {
    total,
    gradeLabel: gradeLabelForScore(total),
    pitchAngleDeg: Math.round(alphaDeg),
    distanceToPitchM: Math.round(distanceToPitchM),
    distanceToBoundaryM: Math.round(distanceToBoundaryM),
    elevationDeg: Number(elevationDeg.toFixed(1)),
    cValueMm: seat.cValueMm,
    sunStatus: sunEval.status,
    sunPenalty,
    obstructPenalty,
    subScores: {
      angle: Math.round(sAngle),
      elevation: Math.round(sElev),
      distance: Math.round(sDist),
      comfort: Math.round(sComfort),
      cValue: Math.round(sCval),
    },
    warnings,
    highlights,
  };
}
