/** Pure calculations behind the UI: seat colouring and the section list. */
import type { scoreAll } from '../insight';
import type { PriceBand } from '../match';
import { chairColor, DIM, GOLD, OFF, scoreColor, SELECTED, SUN_COLORS } from '../palette';
import type { Section, Stadium } from '../seats';
import { hexToRgb } from './format';

export type ColorMode = 'score' | 'price' | 'sun' | 'real';
export type Scores = ReturnType<typeof scoreAll>;

export interface SectionStats {
  seats: number;
  top: number;
  avg: number;
}

/** Score a seat needs to be highlighted: the top 7% of on-sale seats within budget (101 = none). */
export function bestViewCut(stadium: Stadium, scores: Scores, budget: number): number {
  const values: number[] = [];
  for (const s of stadium.seats) {
    if (s.onSale && (s.price ?? 0) <= budget) values.push(scores.total[s.index]);
  }
  if (!values.length) return 101;
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length * 0.93)];
}

interface ColorOptions {
  stadium: Stadium;
  scores: Scores;
  budget: number;
  colorMode: ColorMode;
  selected: ReadonlySet<number>;
  bands: PriceBand[];
}

/** RGB triplets per seat: `ui` for the current colour mode, `real` for the photo-like seat view. */
export function seatColors({ stadium, scores, budget, colorMode, selected, bands }: ColorOptions) {
  const { seats } = stadium;
  const bestCut = bestViewCut(stadium, scores, budget);
  const bandRgb = bands.map((b) => ({ cap: b.cap, rgb: hexToRgb(b.hex) }));
  const ui = new Float32Array(seats.length * 3);
  const real = new Float32Array(seats.length * 3);
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    real.set(selected.has(i) ? SELECTED : chairColor(s.sectionId, i), i * 3);
    let c: [number, number, number];
    if (selected.has(i)) c = SELECTED;
    else if (!s.onSale) c = OFF;
    else if ((s.price ?? 0) > budget) c = DIM;
    else if (colorMode === 'price') c = (bandRgb.find((b) => (s.price ?? 0) <= b.cap) ?? bandRgb.at(-1)!).rgb;
    else if (colorMode === 'sun') c = SUN_COLORS[scores.sun[i]];
    else if (colorMode === 'real') c = chairColor(s.sectionId, i);
    else c = scores.total[i] >= bestCut ? GOLD : scoreColor(scores.total[i]);
    ui.set(c, i * 3);
  }
  return { ui, real };
}

export function sectionStats(stadium: Stadium, scores: Scores): Map<string, SectionStats> {
  const map = new Map<string, SectionStats>();
  for (const section of stadium.sections) {
    let seats = 0;
    let sum = 0;
    let top = 0;
    for (const row of stadium.rowsBySection.get(section.id)!) {
      for (const s of row) {
        if (!s.onSale) continue;
        seats++;
        const score = scores.total[s.index];
        sum += score;
        if (score > top) top = score;
      }
    }
    map.set(section.id, { seats, top, avg: seats ? sum / seats : 0 });
  }
  return map;
}

/** Sections on sale: those within budget first, then by their best seat. */
export function listedSections(stadium: Stadium, stats: Map<string, SectionStats>, budget: number): Section[] {
  const affordable = (s: Section) => ((s.price ?? Infinity) <= budget ? 1 : 0);
  return stadium.sections
    .filter((s) => s.sale !== 'off')
    .sort((a, b) => affordable(b) - affordable(a) || (stats.get(b.id)!.top || 0) - (stats.get(a.id)!.top || 0));
}
