import type { PriceBand } from '../match';
import type { ColorMode } from './derive';

const MODES: [ColorMode, string][] = [
  ['score', 'View quality'],
  ['price', 'Price'],
  ['sun', 'Sun & shade'],
  ['real', '3D look'],
];

const KEYS: Record<Exclude<ColorMode, 'price'>, [string, string][]> = {
  score: [
    ['#ffcc2e', 'Best view zone'],
    ['#29cc9e', 'Great'],
    ['#d95c42', 'Compromised'],
  ],
  sun: [
    ['#57a0ff', 'Shade'],
    ['#f2cc61', 'Glare'],
    ['#ff7338', 'Direct sun'],
    ['#66d1b3', 'Floodlit'],
  ],
  real: [
    ['#faad00', 'East & West'],
    ['#132657', 'North & KMK'],
  ],
};

interface LegendProps {
  colorMode: ColorMode;
  onColorMode: (mode: ColorMode) => void;
  bands: PriceBand[];
  money: (n: number) => string;
  onReset: () => void;
}

/** Colour-mode switch and key, shown over the bowl view. */
export function Legend({ colorMode, onColorMode, bands, money, onReset }: LegendProps) {
  const keys: [string, string][] =
    colorMode === 'price' ? bands.map((b) => [b.hex, `up to ${money(b.cap)}`]) : KEYS[colorMode];
  const allKeys: [string, string][] = [...keys, ['#ff5c61', 'Your pick'], ['#1c2b33', 'Over budget']];
  return (
    <div className="v2-legend">
      <div className="seg modes">
        {MODES.map(([mode, label]) => (
          <button key={mode} className={colorMode === mode ? 'on' : ''} onClick={() => onColorMode(mode)}>
            {label}
          </button>
        ))}
      </div>
      <div className="legend-foot">
        <div className="keys">
          {allKeys.map(([color, label]) => (
            <span key={label}>
              <i style={{ background: color }} />
              {label}
            </span>
          ))}
        </div>
        <button className="ghost" onClick={onReset}>
          Reset view
        </button>
      </div>
    </div>
  );
}
