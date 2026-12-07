import { describe, expect, it } from 'vitest';
import { computeChennaiSunVector } from '../../engine/solar';
import { matchPresets } from '../match';
import { resolveMatch } from '../matches';

describe('match start time', () => {
  it('opens the 12 December match at 2:40 PM with the winter sun in the south-west', () => {
    const [first, ...others] = matchPresets(resolveMatch(''));
    expect(first.id).toBe('match');
    expect(first.istHour * 60).toBeCloseTo(14 * 60 + 40);
    expect(others).toHaveLength(3);
    const sun = computeChennaiSunVector(first);
    expect(sun.isNight).toBe(false);
    expect(sun.azimuthDeg).toBeGreaterThan(200);
    expect(sun.azimuthDeg).toBeLessThan(250);
  });

  it('offers only the standard times for a match without its own', () => {
    expect(matchPresets(resolveMatch('?match=sample-fixture')).map((p) => p.id)).not.toContain('match');
  });
});
