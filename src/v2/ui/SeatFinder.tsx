import { Ticket } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Stadium, V2Seat } from '../seats';

interface SeatFinderProps {
  stadium: Stadium;
  /** `askedFor` is the number typed, which can differ from the seat shown when the row is shorter. */
  onFind: (seat: V2Seat, askedFor: number) => void;
}

/** Look up a seat you have in mind, or already hold: pick stand, row and number to see its view. */
export function SeatFinder({ stadium, onFind }: SeatFinderProps) {
  // Only numbered seating: boxes and the lawn have no seat to look up.
  const sections = stadium.sections.filter((s) => s.sale === 'seated');
  const [sectionId, setSectionId] = useState(sections[0]?.id ?? '');
  const [rowIndex, setRowIndex] = useState(0);
  const [number, setNumber] = useState('');

  const rows = stadium.rowsBySection.get(sectionId) ?? [];
  const row = rows[rowIndex] ?? [];
  const last = Math.max(0, ...row.map((s) => s.seatNumber));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const asked = Math.trunc(Number(number));
    if (!(asked >= 1) || !row.length) return;
    const wanted = Math.min(asked, last);
    const seat = row.find((s) => s.seatNumber === wanted);
    if (seat) onFind(seat, asked);
  };

  if (!sections.length) return null;
  return (
    <details className="finder">
      <summary>
        <Ticket size={15} /> Check a specific seat
      </summary>
      <form onSubmit={submit}>
        <label className="wide">
          Stand
          <select
            value={sectionId}
            onChange={(e) => {
              setSectionId(e.target.value);
              setRowIndex(0);
            }}
          >
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Row
          <select value={rowIndex} onChange={(e) => setRowIndex(Number(e.target.value))}>
            {rows.map((r, i) => (
              <option key={r[0]?.rowLabel ?? i} value={i}>
                {r[0]?.rowLabel}
              </option>
            ))}
          </select>
        </label>
        <label>
          Seat number
          <input
            type="number"
            inputMode="numeric"
            min={1}
            required
            placeholder={`1–${last}`}
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </label>
        <button type="submit" className="primary wide">
          Show this view
        </button>
        <p className="fine wide">Rows and seat numbers follow District's map for this venue.</p>
      </form>
    </details>
  );
}
