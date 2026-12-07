import { ChevronLeft, Eye, Minus, Moon, Plus, Sparkles, Sun, Users } from 'lucide-react';
import { analyticsOn } from '../analytics';
import { useEffect, useRef, type ReactNode } from 'react';
import type { MatchPreset, MatchPresetId, ViewPreference } from '../../types/stadium';
import type { PriceBand } from '../match';
import { Credit } from './Credit';
import type { Section } from '../seats';
import type { SectionStats } from './derive';
import { compactMoney, priceHex } from './format';

interface PlannerPanelProps {
  open: boolean;
  underCard: boolean;
  onToggle: () => void;
  /** Seat lookup, shown above the planner. */
  finder?: ReactNode;
  tickets: number;
  onTickets: (n: number) => void;
  budget: number;
  budgetRange: { min: number; max: number; step: number };
  onBudget: (budget: number) => void;
  bands: PriceBand[];
  money: (n: number) => string;
  preference: ViewPreference;
  onPreference: (p: ViewPreference) => void;
  preset: MatchPreset;
  presets: MatchPreset[];
  onPreset: (id: MatchPresetId) => void;
  onFindBest: () => void;
  sections: Section[];
  stats: Map<string, SectionStats>;
  photos: ReadonlySet<string>;
  activeSectionId?: string;
  onSection: (section: Section) => void;
}

/** Left sidebar (bottom sheet on phones): party size, budget, preferences and the section list. */
export function PlannerPanel(props: PlannerPanelProps) {
  const { tickets, budget, money, preset, bands, budgetRange: range } = props;
  const ticketWord = tickets === 1 ? 'ticket' : 'tickets';
  const seatWords = tickets === 1 ? 'seat' : `${tickets} seats`;
  const scroller = useRef<HTMLDivElement>(null);

  // A collapsed sheet shows its top, so scroll back there.
  useEffect(() => {
    if (!props.open && scroller.current) scroller.current.scrollTop = 0;
  }, [props.open]);

  return (
    <aside className={`v2-panel ${props.open ? 'open' : 'closed'} ${props.underCard ? 'under-card' : ''}`}>
      <button className="panel-toggle" onClick={props.onToggle} aria-label="Toggle planner">
        <ChevronLeft size={18} />
      </button>
      <div className="panel-scroll" ref={scroller}>
        <button className="sheet-head" onClick={props.onToggle} aria-label="Expand or collapse planner">
          <i />
          <span>
            {tickets} {ticketWord} · up to {money(budget)} · {preset.shortLabel}
          </span>
        </button>
        <button className="cta peek-cta" onClick={props.onFindBest}>
          <Sparkles size={17} /> Quick pick: best {seatWords}
        </button>
        {props.finder}

        <section className="block">
          <h3>
            <Users size={15} /> Who&rsquo;s going
          </h3>
          <div className="row between">
            <div className="stepper">
              <button onClick={() => props.onTickets(Math.max(1, tickets - 1))} aria-label="Fewer tickets">
                <Minus size={16} />
              </button>
              <span>
                <b>{tickets}</b> {ticketWord}
              </span>
              <button onClick={() => props.onTickets(Math.min(6, tickets + 1))} aria-label="More tickets">
                <Plus size={16} />
              </button>
            </div>
          </div>
          <label className="slider">
            <span>
              Budget per ticket <b>{money(budget)}</b>
            </span>
            <input
              type="range"
              min={range.min}
              max={range.max}
              step={range.step}
              value={Math.min(range.max, Math.max(range.min, budget))}
              onChange={(e) => props.onBudget(+e.target.value)}
            />
            <div className="ticks">
              {bands.slice(0, 6).map((b) => (
                <i key={b.cap}>{compactMoney(b.cap)}</i>
              ))}
            </div>
          </label>
        </section>

        <section className="block">
          <h3>
            <Eye size={15} /> What do you want to see
          </h3>
          <div className="seg two">
            <button className={props.preference === 'purist' ? 'on' : ''} onClick={() => props.onPreference('purist')}>
              Pitch purist
              <small>Down the wicket, bowler&rsquo;s arm</small>
            </button>
            <button className={props.preference === 'square' ? 'on' : ''} onClick={() => props.onPreference('square')}>
              Boundary action
              <small>Square of the wicket</small>
            </button>
          </div>
          <div className="seg four">
            {props.presets.map((p) => (
              <button
                key={p.id}
                className={preset.id === p.id ? 'on' : ''}
                onClick={() => props.onPreset(p.id)}
                title={p.description}
                aria-label={`${p.shortLabel}. ${p.description}`}
              >
                {p.id === 'ipl_night' ? <Moon size={13} /> : <Sun size={13} />}
                {p.shortLabel}
              </button>
            ))}
          </div>
        </section>

        <button className="cta" onClick={props.onFindBest}>
          <Sparkles size={17} /> Find my best {seatWords}
        </button>

        <section className="block list">
          <h3>Sections</h3>
          {props.sections.map((s) => (
            <SectionCard
              key={s.id}
              section={s}
              stats={props.stats.get(s.id)!}
              photo={s.photo && props.photos.has(s.photo) ? s.photo : undefined}
              over={(s.price ?? Infinity) > budget}
              active={props.activeSectionId === s.id}
              bands={bands}
              money={money}
              onClick={() => props.onSection(s)}
            />
          ))}
          <p className="fine">
            Rows, seat counts and blocks come from the venue layout; prices come from this match&rsquo;s config. There
            is no live availability or pricing.
            {props.photos.size > 0 && ' Photos are District reference images, for research only.'}
            {analyticsOn && ' Visits are counted with Google Analytics.'}
          </p>
          <a className="fine credit-line" href="/guide/">
            Read the <b>Chepauk Stadium Guide</b> (stands, shade, gates &amp; metro)
          </a>
          <Credit className="fine credit-line" />
        </section>
      </div>
    </aside>
  );
}

interface SectionCardProps {
  section: Section;
  stats: SectionStats;
  photo?: string;
  over: boolean;
  active: boolean;
  bands: PriceBand[];
  money: (n: number) => string;
  onClick: () => void;
}

function SectionCard({ section: s, stats, photo, over, active, bands, money, onClick }: SectionCardProps) {
  return (
    <button
      className={`card ${over ? 'over' : ''} ${active ? 'active' : ''}`}
      style={{ ['--tier' as string]: s.price ? priceHex(bands, s.price) : '#475569' }}
      onClick={onClick}
    >
      <div className="thumb" style={photo ? { backgroundImage: `url(${photo})` } : undefined}>
        {!photo && <span>{s.standId}</span>}
      </div>
      <div className="meta">
        <div className="line">
          <b>{s.label}</b>
          <em>{s.price ? money(s.price) : '—'}</em>
        </div>
        <div className="line sub">
          {s.sale === 'free' ? (
            <span>Hospitality · free seating</span>
          ) : (
            <span>
              {s.rows} rows · {stats.seats.toLocaleString('en-IN')} seats
            </span>
          )}
          {over ? (
            <span className="warn">over budget</span>
          ) : (
            s.sale === 'seated' && <span className="score">best {Math.round(stats.top)}</span>
          )}
        </div>
        {s.sale === 'seated' && (
          <div className="bar">
            <i style={{ width: `${Math.round(stats.avg)}%` }} />
          </div>
        )}
      </div>
    </button>
  );
}
