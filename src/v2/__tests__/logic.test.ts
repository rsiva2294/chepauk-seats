import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MATCH_PRESETS } from '../../data/chepaukData';
import { computeChennaiSunVector } from '../../engine/solar';
import { scoreAll } from '../insight';
import { priceBands } from '../match';
import { disposeObjectTree } from '../scene/dispose';
import { seatAtPoint } from '../scene/picking';
import { buildStadium } from '../seats';
import { bestViewCut, listedSections, seatColors, sectionStats } from '../ui/derive';
import { fanVideos } from '../ui/format';

const stadium = buildStadium();
const preset = MATCH_PRESETS[0];
const scores = scoreAll(stadium, preset, computeChennaiSunVector(preset), 'purist');

describe('picking', () => {
  it('returns the seat under a point and nothing off the rows', () => {
    const seat = stadium.rowsBySection.get('C-lower')![10][15];
    expect(seatAtPoint(stadium, 'C-lower', seat)).toBe(seat);
    expect(seatAtPoint(stadium, 'C-lower', { x: 0, z: 0 })).toBeNull();
    expect(seatAtPoint(stadium, 'no-such-section', seat)).toBeNull();
  });
});

describe('UI calculations', () => {
  it('highlights nothing when no seat is within budget', () => {
    expect(bestViewCut(stadium, scores, 0)).toBe(101);
  });

  it('lists on-sale sections with affordable ones first', () => {
    const listed = listedSections(stadium, sectionStats(stadium, scores), 1500);
    const affordable = listed.map((s) => (s.price ?? Infinity) <= 1500);
    expect(listed.every((s) => s.sale !== 'off')).toBe(true);
    expect(affordable).toEqual([...affordable].sort((a, b) => Number(b) - Number(a)));
  });

  it('colours one RGB triplet per seat and marks the picked seats', () => {
    const bands = priceBands(stadium.match);
    const options = { stadium, scores, budget: 3000, colorMode: 'score' as const, bands };
    const { ui, real } = seatColors({ ...options, selected: new Set([0]) });
    expect(ui.length).toBe(stadium.seats.length * 3);
    expect([...ui.slice(0, 3)]).toEqual([...real.slice(0, 3)]);
  });

  it("puts videos of the seat's own tier first", () => {
    expect(fanVideos('C-upper')[0].label).toContain('Upper');
    expect(fanVideos('nowhere-lower')).toEqual([]);
  });
});

describe('disposeObjectTree', () => {
  it('frees geometries, materials and textures once each', () => {
    const texture = new THREE.Texture();
    const geometry = new THREE.BoxGeometry();
    const material = new THREE.MeshBasicMaterial({ map: texture });
    const spies = [texture, geometry, material].map((resource) => vi.spyOn(resource, 'dispose'));
    const root = new THREE.Group().add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, [material]));
    disposeObjectTree(root);
    for (const spy of spies) expect(spy).toHaveBeenCalledOnce();
  });
});
