import { ExternalLink, Eye, X } from 'lucide-react';
import type { SeatScoreBreakdown } from '../../types/stadium';
import type { verdict } from '../insight';
import type { Section, V2Seat } from '../seats';
import { gradeClass } from './format';

export interface SeatDetails {
  seat: V2Seat;
  section: Section;
  breakdown: SeatScoreBreakdown;
  take: ReturnType<typeof verdict>;
}

interface SeatCardProps extends SeatDetails {
  selected: V2Seat[];
  photo?: string;
  money: (n: number) => string;
  /** The seller's seat map, when this match has one. `opensOn` is a section label. */
  booking?: { seller: string; href: string; direct: boolean; area: string; opensOn?: string };
  onClose: () => void;
  onView: () => void;
  /** The visitor followed the link to the seller. */
  onBook: () => void;
}

const SCORE_BARS = ['angle', 'elevation', 'distance', 'comfort', 'cValue'] as const;

/** Details of the picked seat, shown beside the bowl. */
export function SeatCard(props: SeatCardProps) {
  const { seat, section, breakdown, take, selected, photo, money, booking, onClose, onView, onBook } = props;
  const total = selected.reduce((sum, s) => sum + (s.price ?? 0), 0);
  const beside = selected.length > 1 ? ` (+${selected.length - 1} beside)` : '';
  return (
    <div className="v2-card">
      <button className="card-close" onClick={onClose} aria-label="Close seat details">
        <X size={16} />
      </button>
      {photo && (
        <div className="photo" style={{ backgroundImage: `url(${photo})` }}>
          <small>Reference view</small>
        </div>
      )}
      <div className="body">
        <div className="head">
          <div>
            <h2>
              {section.label}
              {seat.boxNumber ? ` · Box ${seat.boxNumber}` : ''}
            </h2>
            <p>
              {section.sale === 'free' ? 'Free seating' : `Row ${seat.rowLabel} · Seat ${seat.seatNumber}${beside}`}
            </p>
          </div>
          {seat.onSale && (
            <div className={`ring ${gradeClass(breakdown.total)}`}>
              <b>{breakdown.total}</b>
              <span>/100</span>
            </div>
          )}
        </div>

        {!seat.onSale && <p className="status">Not on sale for this match.</p>}
        {seat.onSale && (
          <>
            <div className="grade">{take.grade}</div>
            <p className="headline">{take.headline}</p>
            <ul className="pc">
              {take.pros.map((p) => (
                <li key={p} className="pro">
                  {p}
                </li>
              ))}
              {take.cons.map((p) => (
                <li key={p} className="con">
                  {p}
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="bars">
          {SCORE_BARS.map((k) => (
            <div key={k}>
              <span>{k === 'cValue' ? 'Sightline' : k[0].toUpperCase() + k.slice(1)}</span>
              <i>
                <b style={{ width: `${breakdown.subScores[k]}%` }} />
              </i>
            </div>
          ))}
        </div>

        <div className="foot">
          <div>
            {selected.length > 0 && (
              <>
                <strong>{money(total)}</strong>
                <small>
                  {selected.length} × {money(selected[0].price ?? 0)}
                </small>
              </>
            )}
          </div>
          <button className="primary" onClick={onView}>
            <Eye size={16} /> View from this seat
          </button>
        </div>
        {booking && seat.onSale ? (
          <>
            <a className="book" href={booking.href} target="_blank" rel="noopener noreferrer" onClick={onBook}>
              {booking.direct ? `Book ${booking.area} on ${booking.seller}` : `Open ${booking.seller}'s seat map`}{' '}
              <ExternalLink size={14} />
            </a>
            <p className="fine book-note">
              {!booking.direct && (
                <>
                  {booking.opensOn && `It opens on ${booking.opensOn}. `}
                  <b>Choose {booking.area}</b> on their map.{' '}
                </>
              )}
              {section.sale === 'seated' && `Look for Row ${seat.rowLabel} there.`}
            </p>
          </>
        ) : (
          <p className="fine">Prototype. Nothing is booked or charged.</p>
        )}
      </div>
    </div>
  );
}
