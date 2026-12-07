import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import type { ReactNode } from 'react';
import type { MatchPreset } from '../../types/stadium';
import { nearestGate } from '../gates';
import { fanVideos, gradeClass } from './format';
import type { SeatDetails } from './SeatCard';

const SUN_LABELS = ['Floodlit evening', 'In shade', 'Low-sun glare', 'Direct sun'];

interface SeatHudProps extends SeatDetails {
  sun: number;
  preset: MatchPreset;
  money: (n: number) => string;
  onBack: () => void;
  onStep: (dRow: number, dCol: number) => void;
  /** Photo comparison controls, when a reference photo exists. */
  children?: ReactNode;
}

/** Overlay for the first-person seat view. */
export function SeatHud({
  seat,
  section,
  breakdown,
  take,
  sun,
  preset,
  money,
  onBack,
  onStep,
  children,
}: SeatHudProps) {
  const videos = fanVideos(seat.sectionId);
  return (
    <>
      <button className="hud-back" onClick={onBack}>
        <ArrowLeft size={16} /> Stadium
      </button>
      <div className="hud-top">
        <b>
          {section.label}
          {seat.boxNumber ? ` · Box ${seat.boxNumber}` : ''} ·{' '}
          {section.sale === 'free' ? 'Free seating' : `Row ${seat.rowLabel} · Seat ${seat.seatNumber}`}
        </b>
        <span>
          {seat.onSale ? (seat.price ? money(seat.price) : '') : 'Not on sale'} · {breakdown.distanceToPitchM} m from
          the pitch · {breakdown.elevationDeg}&deg; down · Enter via Gate {nearestGate(seat.angleDeg).gate}
        </span>
      </div>
      <div className="hud-verdict">
        <div className={`ring sm ${gradeClass(breakdown.total)}`}>
          <b>{breakdown.total}</b>
        </div>
        <div>
          <strong>{take.grade}</strong>
          <p>{take.headline}</p>
          <span className={`sunchip s${sun}`}>
            {SUN_LABELS[sun]} · {preset.shortLabel}
          </span>
          {videos.length > 0 && (
            <div className="fan-videos">
              <small>Fan videos from this stand</small>
              {videos.map((v) => (
                <a key={v.url} href={v.url} target="_blank" rel="noopener noreferrer">
                  {v.label} ↗
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
      {children}
      <div className="hud-pad">
        <button onClick={() => onStep(1, 0)} aria-label="One row back">
          <ArrowUp size={18} />
        </button>
        <div>
          <button onClick={() => onStep(0, -1)} aria-label="Seat left">
            <ArrowLeft size={18} />
          </button>
          <button onClick={() => onStep(-1, 0)} aria-label="One row forward">
            <ArrowDown size={18} />
          </button>
          <button onClick={() => onStep(0, 1)} aria-label="Seat right">
            <ArrowRight size={18} />
          </button>
        </div>
        <small>Drag to look around · scroll to zoom · arrow keys move seat · Esc to leave</small>
      </div>
    </>
  );
}
