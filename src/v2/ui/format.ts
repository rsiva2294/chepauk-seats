import { STAND_DEFINITIONS } from '../../data/chepaukData';
import type { StandId } from '../../types/stadium';
import type { PriceBand } from '../match';

/** Fan footage for the stand a seat is in, with the clips for the seat's own tier first. */
export function fanVideos(sectionId: string): { label: string; url: string }[] {
  const [stand, tier] = sectionId.split('-');
  const list = STAND_DEFINITIONS[stand as StandId]?.referenceVideos ?? [];
  const mine = (v: { label: string }) => {
    const label = v.label.toLowerCase();
    return !!tier && (label.includes(tier) || (tier === 'upper' && label.includes('terrace')));
  };
  return [...list.filter(mine), ...list.filter((v) => !mine(v))].map((v) => ({
    ...v,
    label: v.label.replace(/\s*\(YouTube\)$/, ''),
  }));
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function priceHex(bands: PriceBand[], price: number): string {
  for (const b of bands) if (price <= b.cap) return b.hex;
  return bands[bands.length - 1]?.hex ?? '#94a3b8';
}

export function compactMoney(n: number): string {
  return n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n);
}

export function gradeClass(score: number): string {
  return score >= 88 ? 'g-prime' : score >= 76 ? 'g-great' : score >= 62 ? 'g-good' : 'g-ok';
}
