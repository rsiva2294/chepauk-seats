import type { MatchConfig } from '../match';
import { Credit } from './Credit';

export function TopBar({ match }: { match: MatchConfig }) {
  return (
    <header className="v2-top">
      <div className="brand">
        <span className="brand-mark" />
        <div>
          <strong>Chepauk</strong>
          <span>Seat finder</span>
        </div>
      </div>
      <div className="match">
        <b>{match.title}</b>
        {match.subtitle && <span>{match.subtitle}</span>}
      </div>
      <a className="credit-pill guide-pill" href="/guide/">
        <b>Stadium guide</b>
      </a>
      <Credit className="credit-pill" />
      <span className="badge">Prototype</span>
    </header>
  );
}
