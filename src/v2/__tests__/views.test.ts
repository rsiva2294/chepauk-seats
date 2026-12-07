import { describe, expect, it } from 'vitest';
import { REF_VIEWS } from '../refViews';
import { buildStadium } from '../seats';
import { CHAIR_HIDE_DIST, CROWD_MAX, CROWD_MIN_DIST } from '../crowd';
import { chairColor, SUN_COLORS, scoreColor } from '../palette';

describe('seat-view presets', () => {
  const stadium = buildStadium();

  it('has a camera preset for every seated section, within sane bounds', () => {
    for (const s of stadium.sections.filter((x) => x.sale === 'seated')) {
      const v = REF_VIEWS[s.id];
      expect(v, s.id).toBeDefined();
      expect(v.rowFrac).toBeGreaterThanOrEqual(0);
      expect(v.rowFrac).toBeLessThanOrEqual(1);
      expect(v.angFrac).toBeGreaterThanOrEqual(0);
      expect(v.angFrac).toBeLessThanOrEqual(1);
      expect(v.fov).toBeGreaterThan(35);
      expect(v.fov).toBeLessThan(85);
      expect(Math.abs(v.pitch)).toBeLessThan(0.4);
    }
  });
});

describe('crowd and chair rendering limits', () => {
  it('keeps the crowd inside the mobile triangle budget and clear of the camera', () => {
    expect(CROWD_MAX * 2).toBeLessThan(20_000);
    expect(CHAIR_HIDE_DIST).toBeLessThan(CROWD_MIN_DIST);
  });

  it('keeps cosmetic chair colours separate from data colours', () => {
    const data = [...SUN_COLORS, scoreColor(40), scoreColor(95)].map((c) => c.join());
    for (const id of ['H-upper', 'C-lower', 'KMK-upper']) expect(data).not.toContain(chairColor(id, 3).join());
  });

  it('colours chairs per stand: north end and KMK blue, east and west yellow', () => {
    const blueish = (c: number[]) => c[2] > c[0];
    for (const id of ['H-upper', 'G-upper', 'F-lower', 'KMK-upper']) expect(blueish(chairColor(id, 1)), id).toBe(true);
    for (const id of ['E-lower', 'D-upper', 'C-lower', 'K-upper', 'J-lower', 'I-upper'])
      expect(blueish(chairColor(id, 1)), id).toBe(false);
  });
});

describe('entry gates', () => {
  it('maps a seat bearing to the nearest of the 17 gates, including across north', async () => {
    const { nearestGate } = await import('../gates');
    expect(nearestGate(3).gate).toBe('10');
    expect(nearestGate(355).gate).toBe('11');
    expect(nearestGate(240).gate).toBe('16');
    expect(nearestGate(210).gate).toBe('17');
  });
});
