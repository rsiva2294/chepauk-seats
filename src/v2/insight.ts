import { scoreSeat } from '../engine/scoring';
import type {
  MatchPreset,
  SeatScoreBreakdown,
  SunExposureStatus,
  SunVectorInfo,
  ViewPreference,
} from '../types/stadium';
import type { Stadium, V2Seat } from './seats';

export interface Scored {
  total: Float32Array;
  sun: Uint8Array; // 0 night, 1 shaded, 2 partial, 3 direct
}

const SUN_CODE: Record<SunExposureStatus, number> = { night: 0, shaded: 1, partial_glare: 2, direct_sun: 3 };

export function scoreAll(
  stadium: Stadium,
  preset: MatchPreset,
  sun: SunVectorInfo,
  preference: ViewPreference,
): Scored {
  const n = stadium.seats.length;
  const total = new Float32Array(n);
  const sunCodes = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const b = scoreSeat(stadium.seats[i], preset, sun, preference);
    total[i] = b.total;
    sunCodes[i] = SUN_CODE[b.sunStatus];
  }
  return { total, sun: sunCodes };
}

export function detail(
  seat: V2Seat,
  preset: MatchPreset,
  sun: SunVectorInfo,
  preference: ViewPreference,
): SeatScoreBreakdown {
  return scoreSeat(seat, preset, sun, preference);
}

export interface Verdict {
  grade: string;
  headline: string;
  pros: string[];
  cons: string[];
}

export function verdict(seat: V2Seat, b: SeatScoreBreakdown, preset: MatchPreset): Verdict {
  const pros: string[] = [];
  const cons: string[] = [];

  if (b.pitchAngleDeg <= 22) pros.push('Straight down the pitch, like the bowler’s arm');
  else if (b.pitchAngleDeg >= 68) pros.push('Square of the wicket: cuts, pulls and boundary fielding');
  else pros.push('Balanced diagonal view of the pitch and outfield');

  if (b.elevationDeg >= 11 && b.elevationDeg <= 26) pros.push(`Good height (${b.elevationDeg}° down to the pitch)`);
  else if (b.elevationDeg < 11) cons.push(`Low angle (${b.elevationDeg}°), so fielders can block the play`);
  else cons.push(`Steep (${b.elevationDeg}°), looking down on the action`);

  if (b.distanceToPitchM <= 85) pros.push(`Close: ${b.distanceToPitchM} m to the pitch`);
  else if (b.distanceToPitchM > 125) cons.push(`Far: ${b.distanceToPitchM} m from the pitch`);

  if (b.sunStatus === 'shaded') pros.push(`In shade at ${preset.shortLabel}`);
  else if (b.sunStatus === 'night') pros.push('Floodlit evening, no sun glare');
  else if (b.sunStatus === 'direct_sun') cons.push(`Direct sun at ${preset.shortLabel}`);
  else if (b.sunStatus === 'partial_glare') cons.push('Shaded, but low sun can glare');

  if (seat.tierKind === 'upper') pros.push('Sea-breeze gap and a wide, elevated view');
  if (seat.tierKind === 'box') pros.push('Air-conditioned hospitality box');
  if (seat.isHospitalityLawn) pros.push('Hospitality lawn with free seating and lounge access');
  for (const w of b.warnings) {
    if (!/sun/i.test(w)) cons.push(w.replace(/\s*\(-\d+ pts\)/, ''));
  }

  const grade = b.gradeLabel;
  const first = pros[0] ?? 'Decent all-round seat';
  const flag = cons.find((c) => !/sun/i.test(c)) ?? cons[0];
  const headline = flag ? `${first}. Watch out: ${flag.charAt(0).toLowerCase()}${flag.slice(1)}.` : `${first}.`;
  return { grade, headline, pros: pros.slice(0, 4), cons: cons.slice(0, 3) };
}

export interface Pick {
  seats: V2Seat[];
  avgScore: number;
}

/** Best run of n adjacent on-sale seats in one row and block, within a per-ticket budget. */
export function bestGroup(
  stadium: Stadium,
  scores: Scored,
  n: number,
  budget: number,
  onlySection?: string,
): Pick | null {
  let best: Pick | null = null;
  let bestObjective = -Infinity;
  for (const section of stadium.sections) {
    if (section.sale !== 'seated') continue;
    if (onlySection && section.id !== onlySection) continue;
    if ((section.price ?? 0) > budget) continue;
    const rows = stadium.rowsBySection.get(section.id)!;
    for (const row of rows) {
      for (let i = 0; i + n <= row.length; i++) {
        let ok = true;
        let sum = 0;
        for (let k = 0; k < n; k++) {
          const s = row[i + k];
          if (!s.onSale || s.blockIndex !== row[i].blockIndex) {
            ok = false;
            break;
          }
          sum += scores.total[s.index];
        }
        if (!ok) continue;
        const avg = sum / n;
        const objective = avg - (section.price ?? 0) / 10000;
        if (objective > bestObjective) {
          bestObjective = objective;
          best = { seats: row.slice(i, i + n), avgScore: avg };
        }
      }
    }
  }
  return best;
}

/** n adjacent on-sale seats starting at (or just before) the clicked seat. */
export function groupAround(stadium: Stadium, seat: V2Seat, n: number): V2Seat[] {
  if (!seat.onSale) return [];
  const section = stadium.sectionById.get(seat.sectionId)!;
  if (section.sale === 'free') {
    // Free seating (lawn, hospitality boxes) is sold per seat: take the n seats nearest the click
    // (within the same box for boxes), not the whole lawn or box.
    return stadium.seats
      .filter(
        (s) =>
          s.sectionId === seat.sectionId && s.onSale && (seat.tierKind !== 'box' || s.boxNumber === seat.boxNumber),
      )
      .map((s) => ({ s, d: Math.hypot(s.x - seat.x, s.y - seat.y, s.z - seat.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n)
      .map((o) => o.s);
  }
  const row = stadium.rowsBySection.get(seat.sectionId)![seat.rowIndex];
  const idx = row.indexOf(seat);
  for (let start = idx; start > idx - n; start--) {
    if (start < 0 || start + n > row.length) continue;
    let ok = true;
    for (let k = 0; k < n; k++) {
      const s = row[start + k];
      if (!s.onSale || s.blockIndex !== seat.blockIndex) {
        ok = false;
        break;
      }
    }
    if (ok) return row.slice(start, start + n);
  }
  return [seat];
}

export function neighbour(stadium: Stadium, seat: V2Seat, dRow: number, dCol: number): V2Seat {
  const rows = stadium.rowsBySection.get(seat.sectionId)!;
  const targetRow = Math.min(rows.length - 1, Math.max(0, seat.rowIndex + dRow));
  const row = rows[targetRow];
  if (dRow === 0) {
    const i = row.indexOf(seat) + dCol;
    return row[Math.min(row.length - 1, Math.max(0, i))];
  }
  let best = row[0];
  let bestD = Infinity;
  for (const s of row) {
    const d = Math.abs(s.angleUnwrapped - seat.angleUnwrapped);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}
