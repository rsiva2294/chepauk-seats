import { MATCH_PRESETS } from '../data/chepaukData';
import type { MatchPreset, MatchPresetId } from '../types/stadium';

/**
 * Everything that changes from one match to the next lives in a MatchConfig.
 * The stadium geometry, scoring and UI are match-agnostic; to run another fixture,
 * add a file in ./matches and register it in ./matches/index.ts.
 *
 * Prices are display-only. There is no live inventory or live pricing anywhere in the app.
 */
export interface MatchBanners {
  /** Primary tournament/event banner text (e.g. "BIG BASH CHENNAI", "TATA IPL"). */
  event: string;
  /** Local/Tamil city label shown between team panels (e.g. "சென்னை"). */
  city?: string;
  /** Team names rotated across stand fascia panels. */
  teams?: readonly string[];
  /** Left-to-right gradient colours for the fascia ribbon. */
  gradient: readonly [string, string, ...string[]];
  /** Text colour rendered over the fascia ribbon. */
  textColor: string;
}

export interface MatchConfig {
  /** URL-safe id, selectable with ?match=<id>. */
  id: string;
  title: string;
  subtitle?: string;
  /** Currency symbol shown before prices. */
  currency?: string;
  /**
   * Price per ticket by section id ("C-lower", "KMK-upper", "H-lower" for the lawn).
   * A section that is not listed is treated as not on sale for this match.
   */
  prices: Record<string, number>;
  /** Hospitality box prices by section id then box number, e.g. { 'I-box': { 2: 9000 } }. */
  boxPrices?: Record<string, Record<number, number>>;
  /** This fixture's own date and start time. Offered first, and selected unless `defaultPreset` says otherwise. */
  start?: Omit<MatchPreset, 'id'>;
  /** Other kick-off scenarios offered in the planner (default: all). Drives sun and shade. */
  presets?: MatchPresetId[];
  defaultPreset?: MatchPresetId;
  /** Starting budget per ticket. Defaults to the median section price. */
  defaultBudget?: number;
  /** Per-match stadium fascia banners (LED ribbons, KMK/MCC strips, skybridge wrap). */
  banners?: MatchBanners;
  /** Where to buy tickets. Links open the seller's own seat map, at best on the right stand, never on a seat. */
  booking?: {
    seller: string;
    /** Used for any section without its own link. */
    url: string;
    /** Section id that `url` happens to open on, so the card can say so. */
    opensOn?: string;
    /** Links that open directly on a section (by id) or a hospitality box (`I-box-2`). */
    sectionUrls?: Record<string, string>;
    /** Query parameter the seller reads the number of tickets from, if it has one. */
    ticketsParam?: string;
  };
}

/** The kick-off times the planner offers for a match, its own start first. */
export function matchPresets(m: MatchConfig): MatchPreset[] {
  const others = m.presets ? MATCH_PRESETS.filter((p) => m.presets!.includes(p.id)) : MATCH_PRESETS;
  return m.start ? [{ id: 'match', ...m.start }, ...others] : others;
}

export interface PriceBand {
  /** Upper bound of the band (inclusive). */
  cap: number;
  hex: string;
}

const RAMP = ['#5eead4', '#60a5fa', '#a78bfa', '#f472b6', '#fbbf24', '#fb923c', '#f87171'];

export function allPrices(m: MatchConfig): number[] {
  const out = Object.values(m.prices);
  for (const boxes of Object.values(m.boxPrices ?? {})) out.push(...Object.values(boxes));
  return out.filter((p) => Number.isFinite(p) && p > 0);
}

/** One colour band per distinct price, cheapest first, so the Price mode adapts to any match. */
export function priceBands(m: MatchConfig): PriceBand[] {
  const distinct = [...new Set(allPrices(m))].sort((a, b) => a - b);
  return distinct.map((cap, i) => ({ cap, hex: RAMP[Math.min(i, RAMP.length - 1)] }));
}

export function budgetRange(m: MatchConfig): { min: number; max: number; step: number; start: number } {
  const ps = allPrices(m);
  if (!ps.length) return { min: 0, max: 1000, step: 100, start: 1000 };
  const lo = Math.min(...ps);
  const hi = Math.max(...ps);
  const step = hi - lo > 5000 ? 500 : hi - lo > 1000 ? 100 : 50;
  const sorted = [...ps].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return { min: lo, max: hi, step, start: m.defaultBudget ?? median };
}

/**
 * The seller's link for a section, or for one hospitality box (`<section id>-<box number>`).
 * `direct` says whether it opens there.
 */
export function bookingLink(m: MatchConfig, tickets: number, areaId: string) {
  if (!m.booking) return undefined;
  const { seller, url, opensOn, sectionUrls, ticketsParam } = m.booking;
  const own = sectionUrls?.[areaId];
  const href = new URL(own ?? url);
  if (ticketsParam) href.searchParams.set(ticketsParam, String(tickets));
  return { seller, href: href.toString(), direct: own !== undefined, opensOn };
}

export function formatMoney(m: MatchConfig, n: number): string {
  return `${m.currency ?? '₹'}${n.toLocaleString('en-IN')}`;
}
