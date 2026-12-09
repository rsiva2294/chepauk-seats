import type { MatchConfig } from '../match';

const SHOW =
  'https://www.district.in/sgw/events/buy-page/kfc-big-bash-league--opening-2026--melbourne-renegades-vs-perth-scorchers--12th-dec/shows/6ab41cdeff9f6d388e124409';
/** District's seat map for one numbered stand of this match. */
const districtSeats = (stand: string) => `${SHOW}/${stand}/seats/`;
/** District's page for a free-seating area (a hospitality box or the lawn), which has no seat map. */
const districtArea = (area: string) => `${SHOW}/${area}/details/`;

/**
 * Prices as shown by the District booking flow for the Chepauk BBL opener (see docs/district-seat-data.md).
 * Only the prices are match-specific; this file is a snapshot, not a live feed.
 */
export const bbl2026Opener: MatchConfig = {
  id: 'bbl-2026-opener',
  title: 'Big Bash League Opening 2026',
  subtitle: 'Melbourne Renegades v Perth Scorchers · 12 Dec · M. A. Chidambaram Stadium',
  start: {
    label: '2:40 PM IST · Saturday 12 December',
    shortLabel: '2:40 PM 12 Dec',
    format: 'T20 Day',
    istHour: 14 + 40 / 60,
    dayOfYear: 346,
    description: 'Sun from the south-west. Lower stands C to G are mostly in the sun; I and J are mostly shaded.',
  },
  // For comparison. The ODI preset is left out to keep four choices.
  presets: ['ipl_night', 'ipl_afternoon', 'test_morning'],
  defaultBudget: 3000,
  banners: {
    event: 'BIG BASH CHENNAI',
    city: 'சென்னை · CHENNAI',
    teams: ['MELBOURNE RENEGADES', 'PERTH SCORCHERS'],
    gradient: ['#c81d4e', '#2554c7', '#e35d1c'],
    textColor: '#ffffff',
  },
  booking: {
    seller: 'District',
    url: districtSeats('6ab6aa4cbfc6c75385dd70b8'),
    opensOn: 'D-lower',
    // One link per stand, copied from the address bar after choosing that stand on District.
    sectionUrls: {
      'C-lower': districtSeats('6ab6a85838b2a55086029cda'),
      'D-lower': districtSeats('6ab6aa4cbfc6c75385dd70b8'),
      'E-lower': districtSeats('6ab6afdae37066e2ef544862'),
      'F-lower': districtSeats('6ab6b5952bdbcbfd4ae14228'),
      'I-lower': districtSeats('6ab6b7614f41e28d91083ebe'),
      'J-lower': districtSeats('6ab6b8afd74a513d95ffa72b'),
      'K-lower': districtSeats('6ab6b98c4bf6e6be6ae66401'),
      'C-upper': districtSeats('6ab6ba4b30b29b65780f8c11'),
      'D-upper': districtSeats('6ab6bb2c0542405df469a11c'),
      'E-upper': districtSeats('6ab6beefced3ae43316fb324'),
      'F-upper': districtSeats('6ab6bfcd2cfe3b37dfaabc29'),
      'G-upper': districtSeats('6ab6c11747d1bf5d7eac6370'),
      'H-upper': districtSeats('6ab6c1f65205263f3f6921c9'),
      'I-upper': districtSeats('6ab6c2faec5789bdc6c30b04'),
      'J-upper': districtSeats('6ab6c3a777f22d5d5643e1f9'),
      'K-upper': districtSeats('6ab6c4e030b29b6578112ebb'),
      'KMK-upper': districtSeats('6aba75785c516883b18fcb4f'),
      'KMK-lower': districtSeats('6ab6c7fbcf6287ca293959ee'),
      'H-lower': districtArea('6abd253932282416e596f96e'),
      'F-lowerbox-1': districtArea('6abd0a21c55b1c4a6805ece7'),
      'F-box-1': districtArea('6abd1f84476e617d8da97b34'),
      'F-box-6': districtArea('6abd211c806be81c41686df1'),
      'H-box-1': districtArea('6abd23145ce0193a5ce5cf74'),
      'H-box-6': districtArea('6abd24e15abe0bf46111bebb'),
      'I-box-2': districtArea('6abd25d7599ed414668a0348'),
      'I-box-3': districtArea('6abd261caaa0acf2b1133432'),
      'I-box-6': districtArea('6abd273a0d31b4c5a71b3c24'),
      'J-box-1': districtArea('6abd27dce2fff3ac0f06b2ad'),
      'J-box-4': districtArea('6abd29ed539287f037738039'),
      'J-box-6': districtArea('6abd2a7a6624bfd688a28fe6'),
    },
    ticketsParam: 'seat_count',
  },
  prices: {
    'C-lower': 1500,
    'D-lower': 1500,
    'E-lower': 1500,
    'F-lower': 1500,
    'I-lower': 2500,
    'J-lower': 2500,
    'K-lower': 2500,
    'C-upper': 2000,
    'D-upper': 2000,
    'E-upper': 2000,
    'I-upper': 2000,
    'J-upper': 2000,
    'K-upper': 2000,
    'F-upper': 1500,
    'H-upper': 1500,
    'G-upper': 1500,
    'KMK-upper': 3500,
    'KMK-lower': 12500,
    'H-lower': 15000, // hospitality lawn, free seating
  },
  // E Box 3 (₹6,000) had sold out by 7 December, as had F Lower Box 2.
  boxPrices: {
    'F-lowerbox': { 1: 6000 },
    'I-box': { 2: 9000, 3: 9000, 6: 9000 },
    'J-box': { 1: 9000, 4: 9000, 6: 9000 },
    'F-box': { 1: 10000, 6: 10000 },
    'H-box': { 1: 10000, 6: 10000 },
  },
};
