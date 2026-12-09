import { STAND_DEFINITIONS, STAND_ORDER, VENUE_META } from '../data/chepaukData';
import type { MatchPreset, SeatRecord, StandDefinition, SunExposureStatus, SunVectorInfo } from '../types/stadium';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Computes Chennai's solar vector (azimuth clockwise from True North, altitude above horizon)
 * and Three.js directional vector (+X East, +Y Up, -Z North) for a given match preset.
 */
export function computeChennaiSunVector(preset: MatchPreset): SunVectorInfo {
  if (preset.istHour >= 18.25 || preset.istHour <= 5.5) {
    return {
      isNight: true,
      altitudeDeg: -15,
      azimuthDeg: 270,
      dirX: -0.5,
      dirY: 0.85,
      dirZ: 0.1,
      label: 'Night Match · 4 LED Floodlight Towers Active',
    };
  }

  const latRad = VENUE_META.latDeg * DEG2RAD;
  // Approximate solar declination for day of year
  const declRad = 23.44 * DEG2RAD * Math.sin(((2 * Math.PI) / 365) * (preset.dayOfYear - 81));
  // IST is UTC+5:30 (82.5°E meridian); Chennai is 80.27944°E (~8.9 min behind IST solar noon)
  const solarTimeHours = preset.istHour + (VENUE_META.lngDeg - 82.5) / 15;
  const hourAngleRad = (solarTimeHours - 12) * 15 * DEG2RAD;

  const sinAlt = Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  // Azimuth components: East (+X), North (-Z)
  const east = -Math.cos(declRad) * Math.sin(hourAngleRad);
  const north = Math.cos(latRad) * Math.sin(declRad) - Math.sin(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);
  const azRad = Math.atan2(east, north);
  const azimuthDeg = (((azRad * RAD2DEG) % 360) + 360) % 360;
  const altitudeDeg = altRad * RAD2DEG;

  const cosAlt = Math.cos(altRad);
  const dirX = cosAlt * Math.sin(azRad);
  const dirY = Math.sin(altRad);
  const dirZ = -cosAlt * Math.cos(azRad);

  const compassDir = azimuthDeg < 45 || azimuthDeg >= 315 ? 'N' : azimuthDeg < 135 ? 'E' : azimuthDeg < 225 ? 'S' : 'W';

  return {
    isNight: false,
    altitudeDeg: Number(altitudeDeg.toFixed(1)),
    azimuthDeg: Number(azimuthDeg.toFixed(1)),
    dirX,
    dirY,
    dirZ,
    label: `Sun ${altitudeDeg.toFixed(0)}° alt · ${compassDir} (${azimuthDeg.toFixed(0)}°)`,
  };
}

function isAngleWithinSector(angleDeg: number, startDeg: number, endDeg: number): boolean {
  const norm = ((angleDeg % 360) + 360) % 360;
  const s = ((startDeg % 360) + 360) % 360;
  const e = ((endDeg % 360) + 360) % 360;
  if (s <= e) {
    return norm >= s && norm <= e;
  }
  return norm >= s || norm <= e;
}

/**
 * Casts an analytic solar shadow ray from the seat toward the sun against:
 * 1) The stand's own PTFE / Pavilion canopy and Upper bowl structure behind the seat
 * 2) The opposite stadium rim for low-angle morning/evening sun
 */
export function evaluateSeatSunExposure(
  seat: SeatRecord,
  stand: StandDefinition,
  sun: SunVectorInfo,
): { status: SunExposureStatus; glareAngleDeg: number } {
  if (sun.isNight || sun.altitudeDeg <= 1) {
    return { status: 'night', glareAngleDeg: 180 };
  }

  // Vector from seat toward pitch center (0, 0, 0)
  const toPitchLen = Math.hypot(-seat.x, -seat.eyeY, -seat.z) || 1;
  const pitchDirX = -seat.x / toPitchLen;
  const pitchDirY = -seat.eyeY / toPitchLen;
  const pitchDirZ = -seat.z / toPitchLen;

  const dotGlare = Math.max(-1, Math.min(1, pitchDirX * sun.dirX + pitchDirY * sun.dirY + pitchDirZ * sun.dirZ));
  const glareAngleDeg = Math.acos(dotGlare) * RAD2DEG;

  // Test 1: Ray intersection with any stand's roof canopy plane (including adjacent stand canopies)
  let shaded = false;
  if (sun.dirY > 0.05) {
    for (const sId of STAND_ORDER) {
      const canopyStand = STAND_DEFINITIONS[sId];
      if (canopyStand.roofHeightM <= seat.eyeY) continue;
      const tRoof = (canopyStand.roofHeightM - seat.eyeY) / sun.dirY;
      const hitX = seat.x + sun.dirX * tRoof;
      const hitZ = seat.z + sun.dirZ * tRoof;
      const hitRadius = Math.hypot(hitX, hitZ);
      const hitAz = (((Math.atan2(hitX, -hitZ) * RAD2DEG) % 360) + 360) % 360;

      if (
        hitRadius >= canopyStand.roofInnerRadiusM &&
        hitRadius <= canopyStand.roofOuterRadiusM + 3 &&
        isAngleWithinSector(
          hitAz,
          canopyStand.tiers.upper.startDeg ?? canopyStand.startDeg,
          canopyStand.tiers.upper.endDeg ?? canopyStand.endDeg,
        )
      ) {
        shaded = true;
        break;
      }
    }
  }

  // Test 2: Hospitality Box / Upper tier concrete overhang shading Lower back rows & A/C boxes
  if (!shaded && seat.tierKind === 'box') {
    shaded = true; // A/C Boxes are recessed beneath Upper deck + behind tinted glass
  }

  if (!shaded && seat.tierKind === 'lower' && sun.dirY > 0.05) {
    // The box level's soffit overhangs the back of the lower tier, from its nose to the end of the upper deck
    const { box, upper } = stand.tiers;
    const upperDeckY = box.startHeightM - 0.55;
    const nose = box.startRadiusM - 1.6;
    const back = upper.startRadiusM + upper.rows * upper.rowDepthM;
    if (upperDeckY > seat.eyeY) {
      const tDeck = (upperDeckY - seat.eyeY) / sun.dirY;
      const hx = seat.x + sun.dirX * tDeck;
      const hz = seat.z + sun.dirZ * tDeck;
      const hr = Math.hypot(hx, hz);
      const haz = (((Math.atan2(hx, -hz) * RAD2DEG) % 360) + 360) % 360;
      if (
        hr >= nose &&
        hr <= back &&
        isAngleWithinSector(haz, stand.tiers.upper.startDeg ?? stand.startDeg, stand.tiers.upper.endDeg ?? stand.endDeg)
      ) {
        shaded = true;
      }
    }
  }

  // Test 3: Ray leaves bowl toward sun; check if opposite stadium stand wall (r~106, y~39) blocks low sun
  if (!shaded && sun.dirY > 0.02) {
    // Solve intersection with cylinder r = 106.5 m
    const rWall = 106.5;
    const a = sun.dirX * sun.dirX + sun.dirZ * sun.dirZ;
    if (a > 0.001) {
      const b = 2 * (seat.x * sun.dirX + seat.z * sun.dirZ);
      const c = seat.x * seat.x + seat.z * seat.z - rWall * rWall;
      const disc = b * b - 4 * a * c;
      if (disc > 0) {
        const tWall = (-b + Math.sqrt(disc)) / (2 * a);
        if (tWall > 3) {
          const hitY = seat.eyeY + sun.dirY * tWall;
          if (hitY < 39.5) {
            shaded = true;
          }
        }
      }
    }
  }

  if (shaded) {
    // Even if seat body is shaded under roof front edge, low sun near sightline can still cause glare
    if (glareAngleDeg < 26 && sun.altitudeDeg < 34) {
      return { status: 'partial_glare', glareAngleDeg };
    }
    return { status: 'shaded', glareAngleDeg };
  }

  return { status: 'direct_sun', glareAngleDeg };
}
