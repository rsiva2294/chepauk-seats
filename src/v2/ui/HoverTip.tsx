import type { Section, V2Seat } from '../seats';

export interface Hover {
  seat: V2Seat;
  x: number;
  y: number;
}

interface HoverTipProps {
  hover: Hover;
  section: Section;
  score: number;
  money: (n: number) => string;
}

export function HoverTip({ hover: { seat, x, y }, section, score, money }: HoverTipProps) {
  return (
    <div
      className="tip"
      style={{ left: Math.min(x + 14, window.innerWidth - 250), top: Math.min(y + 14, window.innerHeight - 64) }}
    >
      <b>
        {section.label} · Row {seat.rowLabel} · Seat {seat.seatNumber}
      </b>
      <span>
        {!seat.onSale
          ? 'Not on sale for this match'
          : `${seat.price ? money(seat.price) : ''} · view ${Math.round(score)}`}
      </span>
    </div>
  );
}
