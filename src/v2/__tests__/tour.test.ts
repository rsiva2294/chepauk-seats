import { describe, expect, it } from 'vitest';
import { polarToWorld } from '../../engine/stadiumLayout';
import { MATCHES } from '../matches';
import { buildStadium } from '../seats';
import { cameraAt, fitFov, seatFor, shotAt, SHOTS, TOUR_SECONDS } from '../tour';

describe('drone tour', () => {
  const stadium = buildStadium(MATCHES[0]);

  it('starts and ends on black and plays every shot in order', () => {
    expect(shotAt(0).black).toBe(1);
    expect(shotAt(TOUR_SECONDS).black).toBe(1);
    expect(shotAt(TOUR_SECONDS + 10).index).toBe(SHOTS.length - 1);
    const seen = new Set<number>();
    for (let t = 0; t < TOUR_SECONDS; t += 0.5) seen.add(shotAt(t).index);
    expect([...seen]).toEqual(SHOTS.map((_, i) => i));
  });

  it('carries the camera straight on wherever a shot does not fade', () => {
    SHOTS.forEach((shot, i) => {
      if (i === 0 || shot.fade) return;
      const end = cameraAt(stadium, SHOTS[i - 1], 1).position;
      const start = cameraAt(stadium, shot, 0).position;
      expect(Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z)).toBeLessThan(0.01);
    });
  });

  it("lands the dive exactly at the seat's eye", () => {
    const dive = SHOTS.find((s) => s.to.at === 'seat' && s.from.at !== 'seat')!;
    const seat = seatFor(stadium, dive.seat!);
    const eye = polarToWorld(seat.radiusM, seat.angleDeg, seat.eyeY + 0.05);
    const { position } = cameraAt(stadium, dive, 1);
    expect(position.x).toBeCloseTo(eye.x);
    expect(position.y).toBeCloseTo(eye.y);
    expect(position.z).toBeCloseTo(eye.z);
  });

  it('widens the view on upright screens only', () => {
    expect(fitFov(40, 16 / 9)).toBeCloseTo(40);
    expect(fitFov(40, 9 / 16)).toBeGreaterThan(80);
  });
});
