import { describe, expect, it } from 'vitest';
import { MATCH_PRESETS, STAND_ORDER } from '../../data/chepaukData';
import { scoreSeat } from '../scoring';
import { computeChennaiSunVector } from '../solar';
import { rowIndexToLabel } from '../stadiumLayout';
import { buildStadium } from '../../v2/seats';

describe('Chepauk 3D Seat Engine', () => {
  const { seats } = buildStadium();

  it('generates seats across all 11 stands with valid row labels and special zones', () => {
    expect(seats.length).toBeGreaterThan(30000);
    expect(seats.length).toBeLessThanOrEqual(38200);
    const standsPresent = new Set(seats.map((s) => s.standId));
    for (const id of STAND_ORDER) {
      expect(standsPresent.has(id)).toBe(true);
    }

    expect(rowIndexToLabel(0)).toBe('A');
    expect(rowIndexToLabel(25)).toBe('Z');
    expect(rowIndexToLabel(26)).toBe('AA');

    const wheelchairSeats = seats.filter((s) => s.isWheelchairZone);
    expect(wheelchairSeats.length).toBeGreaterThan(0);
    expect(wheelchairSeats.every((s) => s.standId === 'I' && s.tierKind === 'lower')).toBe(true);

    const kmkBoxes = new Set(seats.filter((s) => s.standId === 'KMK' && s.tierKind === 'box').map((s) => s.boxNumber));
    expect(kmkBoxes.size).toBe(18);
  });

  it('computes accurate Chennai sun orientation for afternoon IPL vs night vs morning Test', () => {
    const iplAfternoon = MATCH_PRESETS.find((p) => p.id === 'ipl_afternoon')!;
    const iplNight = MATCH_PRESETS.find((p) => p.id === 'ipl_night')!;
    const testMorning = MATCH_PRESETS.find((p) => p.id === 'test_morning')!;

    const sunAfternoon = computeChennaiSunVector(iplAfternoon);
    const sunNight = computeChennaiSunVector(iplNight);
    const sunMorning = computeChennaiSunVector(testMorning);

    expect(sunAfternoon.isNight).toBe(false);
    expect(sunAfternoon.azimuthDeg).toBeGreaterThan(230); // Western sky in afternoon
    expect(sunNight.isNight).toBe(true);
    expect(sunMorning.isNight).toBe(false);
    expect(sunMorning.azimuthDeg).toBeLessThan(160); // Eastern sky in morning
  });

  it('shades West stands (J Lower) and penalizes East stands (D Lower) at 3:30 PM IPL', () => {
    const iplAfternoon = MATCH_PRESETS.find((p) => p.id === 'ipl_afternoon')!;
    const sun = computeChennaiSunVector(iplAfternoon);

    const dLowerRowP = seats.find((s) => s.standId === 'D' && s.tierKind === 'lower' && s.rowLabel === 'P')!;
    const jLowerRowP = seats.find((s) => s.standId === 'J' && s.tierKind === 'lower' && s.rowLabel === 'P')!;

    const dScore = scoreSeat(dLowerRowP, iplAfternoon, sun, 'purist');
    const jScore = scoreSeat(jLowerRowP, iplAfternoon, sun, 'purist');

    expect(dScore.sunStatus).toBe('direct_sun');
    expect(jScore.sunStatus).toBe('shaded');
    expect(jScore.total).toBeGreaterThan(dScore.total);
  });

  it('applies Chepauk grill, railing, scoreboard blind-spot, and camera-shed rules', () => {
    const iplNight = MATCH_PRESETS.find((p) => p.id === 'ipl_night')!;
    const sun = computeChennaiSunVector(iplNight);

    const cLowerFront = seats.find((s) => s.standId === 'C' && s.tierKind === 'lower' && s.rowLabel === 'B')!;
    const cLowerMid = seats.find((s) => s.standId === 'C' && s.tierKind === 'lower' && s.rowLabel === 'N')!;
    const dUpperFront = seats.find((s) => s.standId === 'D' && s.tierKind === 'upper' && s.rowLabel === 'A')!;
    const jUpper = seats.find((s) => s.standId === 'J' && s.tierKind === 'upper' && s.rowLabel === 'J')!;
    const kmkTerrace = seats.find((s) => s.standId === 'KMK' && s.tierKind === 'upper' && s.rowLabel === 'H')!;
    const gUpperCam = seats.find((s) => s.standId === 'G' && s.tierKind === 'upper' && s.isMediaOrCameraZone)!;

    const cFrontScore = scoreSeat(cLowerFront, iplNight, sun, 'purist');
    const cMidScore = scoreSeat(cLowerMid, iplNight, sun, 'purist');
    const dUpFrontScore = scoreSeat(dUpperFront, iplNight, sun, 'purist');
    const jUpScore = scoreSeat(jUpper, iplNight, sun, 'purist');
    const kmkScore = scoreSeat(kmkTerrace, iplNight, sun, 'purist');
    const gCamScore = scoreSeat(gUpperCam, iplNight, sun, 'purist');

    expect(cFrontScore.obstructPenalty).toBeGreaterThanOrEqual(30);
    expect(cMidScore.total).toBeGreaterThan(cFrontScore.total);
    expect(dUpFrontScore.obstructPenalty).toBe(15);
    expect(jUpScore.warnings.some((w) => w.includes('scoreboard'))).toBe(true);
    expect(kmkScore.warnings.some((w) => w.includes('legroom'))).toBe(true);
    expect(gCamScore.warnings.some((w) => w.includes('camera shed'))).toBe(true);
  });

  it('credits upper/box SGSA sightlines, mid-deck hospitality elevation, and H Lower Lawn comfort', () => {
    const iplNight = MATCH_PRESETS.find((p) => p.id === 'ipl_night')!;
    const sun = computeChennaiSunVector(iplNight);

    const gUpperPrime = seats.find(
      (s) => s.standId === 'G' && s.tierKind === 'upper' && s.rowLabel === 'E' && !s.isMediaOrCameraZone,
    )!;
    const fBox = seats.find((s) => s.sectionId === 'F-box')!;
    const iBox = seats.find((s) => s.standId === 'I' && s.tierKind === 'box')!;
    const hLawnFront = seats.find((s) => s.standId === 'H' && s.tierKind === 'lower' && s.rowLabel === 'A')!;

    const gScore = scoreSeat(gUpperPrime, iplNight, sun, 'purist');
    const fBoxScore = scoreSeat(fBox, iplNight, sun, 'purist');
    const iBoxScore = scoreSeat(iBox, iplNight, sun, 'square');
    const hLawnScore = scoreSeat(hLawnFront, iplNight, sun, 'purist');

    expect(gScore.subScores.cValue).toBe(100);
    expect(fBoxScore.subScores.cValue).toBe(100);
    expect(fBoxScore.subScores.elevation).toBe(100);
    expect(fBoxScore.total).toBeGreaterThanOrEqual(88);
    expect(iBoxScore.total).toBeGreaterThanOrEqual(88);
    expect(hLawnScore.obstructPenalty).toBe(0);
    expect(hLawnScore.subScores.comfort).toBeGreaterThan(75);
  });
});
