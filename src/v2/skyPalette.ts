/**
 * Sky colours keyed by the sun's altitude, taken from the reference palette "one day, ten skies".
 * Each stop list runs from the zenith (top) down to the horizon. Morning and evening skies
 * differ at the same altitude (first light is not sunset fire), so each side has its own ladder.
 */
export interface SkyKey {
  alt: number;
  /** zenith, upper-mid, lower-mid, horizon */
  stops: [string, string, string, string];
  /** sun or moon disc colour */
  disc: string;
}

const MIDNIGHT: SkyKey = { alt: -52, stops: ['#04060F', '#0A1024', '#14213F', '#22355E'], disc: '#E0E4FF' };
const NOON: SkyKey = { alt: 62, stops: ['#2D7FD3', '#5FA4E8', '#A9CFF3', '#E9F4FD'], disc: '#FFF8E7' };

/** Ascending altitude. */
const AM: SkyKey[] = [
  MIDNIGHT,
  { alt: -18, stops: ['#0B1026', '#1B2350', '#3A3F7A', '#6E5A93'], disc: '#E0E4FF' }, // Astronomical Dawn
  { alt: -6, stops: ['#1E2A5A', '#3E5A9A', '#8FA6CF', '#D7C3D3'], disc: '#FFF3DF' }, // Blue Hour
  { alt: 0, stops: ['#4B5E9C', '#A58CB8', '#F2A7A0', '#FFD3A5'], disc: '#FFF8E7' }, // First Light
  { alt: 18, stops: ['#8FB8E0', '#BFD6EC', '#E8EEF3', '#F7EFE2'], disc: '#FFF8E7' }, // Morning Haze
  NOON,
];

/** Descending altitude through the afternoon and evening. */
const PM: SkyKey[] = [
  NOON,
  { alt: 31, stops: ['#6FA3D8', '#B9C9D9', '#EBD7B1', '#F6C58A'], disc: '#FFF8E7' }, // Afternoon Gold
  { alt: 6, stops: ['#F2C14E', '#F29A4A', '#E8644C', '#A63D55'], disc: '#FFF8E7' }, // Golden Hour
  { alt: 0, stops: ['#2B1B4A', '#8A2F5E', '#E8554A', '#FFB45E'], disc: '#FFF8E7' }, // Sunset Fire
  { alt: -8, stops: ['#141B3D', '#3D2C6B', '#8C4F8E', '#E58A86'], disc: '#FFE9D0' }, // Dusk Violet
  { alt: -18, stops: ['#0A1026', '#161F4A', '#2C2F64', '#4A3F7A'], disc: '#E0E4FF' },
  MIDNIGHT,
];

function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export interface SkyColours {
  stops: [string, string, string, string];
  disc: string;
}

/** Interpolate the palette for a sun altitude. `morning` picks the ladder (sun east of south). */
export function skyFor(altitudeDeg: number, morning: boolean): SkyColours {
  const ladder = morning ? AM : PM;
  // ladders are ordered along time; AM ascends in altitude, PM descends
  const alt = Math.min(62, Math.max(-52, altitudeDeg));
  for (let i = 0; i < ladder.length - 1; i++) {
    const a = ladder[i];
    const b = ladder[i + 1];
    const lo = Math.min(a.alt, b.alt);
    const hi = Math.max(a.alt, b.alt);
    if (alt >= lo && alt <= hi) {
      const t = (alt - a.alt) / (b.alt - a.alt);
      const stops = a.stops.map((s, k) => mix(s, b.stops[k], t)) as SkyColours['stops'];
      return { stops, disc: mix(a.disc, b.disc, t) };
    }
  }
  return { stops: NOON.stops, disc: NOON.disc };
}
