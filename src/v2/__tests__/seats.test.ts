import { describe, expect, it } from 'vitest';
import { bestGroup, groupAround, scoreAll } from '../insight';
import { buildStadium } from '../seats';
import { budgetRange, priceBands } from '../match';
import { MATCHES, resolveMatch } from '../matches';
import { MATCH_PRESETS } from '../../data/chepaukData';
import { computeChennaiSunVector } from '../../engine/solar';

describe('v2 stadium built from District section data', () => {
  const stadium = buildStadium();

  it('keeps the draw within the mobile triangle budget (12 tris per seat box)', () => {
    console.log('v2 seats', stadium.seats.length, 'triangles', stadium.seats.length * 12);
    expect(stadium.seats.length * 12).toBeLessThan(500_000);
  });

  it('uses the row and seat counts from the seat plan', () => {
    const rows = (id: string) => stadium.rowsBySection.get(id)!.length;
    expect(rows('C-lower')).toBe(30);
    expect(rows('C-upper')).toBe(14);
    expect(rows('I-upper')).toBe(27);
    expect(rows('G-upper')).toBe(25);
    expect(rows('KMK-upper')).toBe(20);
    const c = stadium.seats.filter((s) => s.sectionId === 'C-lower').length;
    expect(c).toBe(2380);
    expect(stadium.sectionById.get('H-upper')!.blocks).toBe(5);
    expect(stadium.sectionById.get('D-upper')!.blocks).toBe(5);
  });

  // As drawn on District's stadium map.
  it('numbers hospitality boxes from the high-bearing end', () => {
    const row = stadium.rowsBySection.get('I-box')![0];
    expect(row[0].boxNumber).toBe(6);
    expect(row[row.length - 1].boxNumber).toBe(1);
  });

  it('puts F Lower Box 1 and 2 behind the F Lower seats, counting up from the Media room', () => {
    const [front] = stadium.rowsBySection.get('F-lowerbox')!;
    expect(front[0].boxNumber).toBe(1);
    expect(front[front.length - 1].boxNumber).toBe(2);
    expect(front.filter((s) => s.onSale).every((s) => s.boxNumber === 1 && s.price === 6000)).toBe(true);
    // Nothing else of F Lower shares their patch of the stand.
    const clash = stadium.seats.filter(
      (s) => s.sectionId === 'F-lower' && s.radiusM > 88 && s.angleDeg > 22.5 && s.angleDeg < 42.7,
    );
    expect(clash).toEqual([]);
  });

  it('has a booking link of its own for every box and section on sale', () => {
    const areas = new Set(
      stadium.seats.filter((s) => s.onSale).map((s) => (s.boxNumber ? `${s.sectionId}-${s.boxNumber}` : s.sectionId)),
    );
    expect([...areas].filter((id) => !stadium.match.booking?.sectionUrls?.[id])).toEqual([]);
  });

  // Each expectation here was read off District's own seat map.
  it('letters and numbers rows the way District does', () => {
    const row = (id: string, label: string) => stadium.rowsBySection.get(id)!.find((r) => r[0].rowLabel === label)!;
    const labels = (id: string) => stadium.rowsBySection.get(id)!.map((r) => r[0].rowLabel);

    // Seat 1 is on the spectator's left, which is the high-bearing end of the row.
    const front = row('D-lower', 'A');
    expect(front).toHaveLength(65);
    expect(front[0].seatNumber).toBe(65);
    expect(front[front.length - 1].seatNumber).toBe(1);

    // Seats 66 and 67 sit either side of an aisle.
    const e = row('D-upper', 'E');
    const [s67, s66] = [67, 66].map((n) => e.find((s) => s.seatNumber === n)!);
    expect(s66.blockIndex).not.toBe(s67.blockIndex);

    expect(labels('D-lower').slice(-4)).toEqual(['AA', 'AB', 'AC', 'AD']);
    expect(labels('F-lower')[14]).toBe('O');
    expect(labels('KMK-upper').slice(0, 4)).toEqual(['AB', 'AA', 'A', 'B']);
    expect(row('KMK-upper', 'AB').some((s) => s.seatNumber === 23)).toBe(true);
  });

  it('finds adjacent best seats and groups them in one row and block', () => {
    const preset = MATCH_PRESETS[0];
    const scores = scoreAll(stadium, preset, computeChennaiSunVector(preset), 'purist');
    const pick = bestGroup(stadium, scores, 3, 3000)!;
    expect(pick.seats).toHaveLength(3);
    expect(new Set(pick.seats.map((s) => s.rowIndex)).size).toBe(1);
    expect(new Set(pick.seats.map((s) => s.blockIndex)).size).toBe(1);
    expect(pick.seats.every((s) => s.onSale && (s.price ?? 0) <= 3000)).toBe(true);
    expect(groupAround(stadium, pick.seats[1], 3)).toHaveLength(3);
  });

  it('picks genuine value views instead of F-lower row-stretch artifacts and honors square preference', () => {
    const night = MATCH_PRESETS.find((p) => p.id === 'ipl_night')!;
    const afternoon = MATCH_PRESETS.find((p) => p.id === 'ipl_afternoon')!;
    const puristPick = bestGroup(stadium, scoreAll(stadium, night, computeChennaiSunVector(night), 'purist'), 2, 3500)!;
    const squareNightPick = bestGroup(
      stadium,
      scoreAll(stadium, night, computeChennaiSunVector(night), 'square'),
      2,
      3500,
    )!;
    const squareAfternoonPick = bestGroup(
      stadium,
      scoreAll(stadium, afternoon, computeChennaiSunVector(afternoon), 'square'),
      2,
      3500,
    )!;
    expect(puristPick.seats[0].sectionId).toBe('G-upper');
    expect(puristPick.avgScore).toBeGreaterThanOrEqual(90);
    expect(['C-upper', 'E-upper', 'I-upper', 'K-upper']).toContain(squareNightPick.seats[0].sectionId);
    expect(squareNightPick.avgScore).toBeGreaterThanOrEqual(90);
    expect(['I-upper', 'K-upper']).toContain(squareAfternoonPick.seats[0].sectionId);
    expect(squareAfternoonPick.avgScore).toBeGreaterThanOrEqual(90);
  });

  it('carries no availability state, only prices from the match config', () => {
    expect(stadium.seats.every((s) => !('sold' in s))).toBe(true);
    expect(stadium.sectionById.get('C-lower')!.price).toBe(1500);
    expect(stadium.sectionById.get('KMK-upper')!.price).toBe(3500);
  });

  it('models non-bleacher lower zones cleanly (H Lawn, G Sightscreen Plaza, KMK Forecourt)', () => {
    const hLower = stadium.seats.filter((s) => s.sectionId === 'H-lower');
    expect(hLower.length).toBe(80);
    expect(hLower.every((s) => s.isHospitalityLawn && s.y <= 0.4)).toBe(true);

    const gLower = stadium.seats.filter((s) => s.sectionId === 'G-lower');
    expect(gLower.every((s) => s.radiusM >= 89.5 && s.y <= 0.5)).toBe(true);

    const kmkLower = stadium.seats.filter((s) => s.sectionId === 'KMK-lower');
    expect(kmkLower.length).toBe(392);
    expect(kmkLower.every((s) => s.angleDeg >= 143 && s.angleDeg <= 172)).toBe(true);
  });
});

describe('matches are configuration, not code', () => {
  it('builds the same venue geometry with different prices and sections on sale', () => {
    const [a, b] = MATCHES;
    const sa = buildStadium(a);
    const sb = buildStadium(b);
    expect(sb.seats.length).toBe(sa.seats.length);
    expect(sb.sectionById.get('C-lower')!.price).toBe(b.prices['C-lower']);
    expect(sb.sectionById.get('KMK-upper')!.sale).toBe('off');
    expect(sb.seats.filter((s) => s.onSale).length).toBeLessThan(sa.seats.filter((s) => s.onSale).length);
  });

  it('derives price bands and budget range from the config', () => {
    for (const m of MATCHES) {
      const bands = priceBands(m);
      const r = budgetRange(m);
      expect(bands.length).toBeGreaterThan(0);
      expect(r.min).toBeLessThanOrEqual(r.start);
      expect(r.start).toBeLessThanOrEqual(r.max);
    }
  });

  it('selects a match from the query string and falls back to the default', () => {
    expect(resolveMatch('?match=sample-fixture').id).toBe('sample-fixture');
    expect(resolveMatch('?match=nope').id).toBe(MATCHES[0].id);
    expect(resolveMatch('').id).toBe(MATCHES[0].id);
  });
});
