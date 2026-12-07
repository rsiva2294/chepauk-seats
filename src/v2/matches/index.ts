import type { MatchConfig } from '../match';
import { bbl2026Opener } from './bbl-2026-opener';
import { sampleFixture } from './sample-fixture';

/** Register new fixtures here. The first one is the default. */
export const MATCHES: MatchConfig[] = [bbl2026Opener, sampleFixture];

/** Pick a match from a query string such as "?match=sample-fixture". Falls back to the default. */
export function resolveMatch(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): MatchConfig {
  const id = new URLSearchParams(search).get('match');
  return MATCHES.find((m) => m.id === id) ?? MATCHES[0];
}
