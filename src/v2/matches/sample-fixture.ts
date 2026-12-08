import type { MatchConfig } from '../match';

/**
 * Placeholder fixture that exists to show the app is not tied to one match: a different
 * title, a different price list, and a smaller set of sections on sale. Prices are made up.
 * Copy this file to start a real fixture.
 */
export const sampleFixture: MatchConfig = {
  id: 'sample-fixture',
  title: 'Sample fixture',
  subtitle: 'Placeholder prices · M. A. Chidambaram Stadium',
  defaultPreset: 'ipl_afternoon',
  banners: {
    event: 'TATA IPL',
    city: 'சென்னை · CHENNAI',
    teams: ['CHENNAI SUPER KINGS'],
    gradient: ['#facc15', '#eab308', '#facc15'],
    textColor: '#111827',
  },
  prices: {
    'C-lower': 800,
    'D-lower': 800,
    'E-lower': 800,
    'I-lower': 1200,
    'J-lower': 1200,
    'K-lower': 1200,
    'C-upper': 600,
    'D-upper': 600,
    'E-upper': 600,
    'I-upper': 900,
    'J-upper': 900,
    'K-upper': 900,
  },
};
