# Adding a match

The app is not tied to one fixture. The stadium geometry, view scoring, sun model and UI are the same for every match. Only the **price list** (and which sections are on sale) changes. Prices are display-only; there is no live availability or live pricing.

## Steps

1. Copy `src/v2/matches/sample-fixture.ts` to `src/v2/matches/<your-match>.ts`.
2. Fill in the `MatchConfig` (type in `src/v2/match.ts`):
   - `id`: URL-safe, used as `?match=<id>`.
   - `title`, `subtitle`: shown in the header.
   - `prices`: price per ticket by section id. Ids are `<stand>-<tier>`: `C-lower`, `K-upper`, `KMK-upper`, and `H-lower` for the hospitality lawn. A section you leave out is drawn muted and is not selectable.
   - `boxPrices` (optional): hospitality boxes by section id then box number, e.g. `{ 'I-box': { 2: 9000 } }`. F Stand's lower boxes are `F-lowerbox`.
   - `start` (recommended): this match's own date and start time (`istHour`, `dayOfYear`, labels). It is offered first and selected, so sun and shade are right for the day.
   - `presets` (optional): which other kick-off scenarios to offer (`ipl_night`, `ipl_afternoon`, `odi_afternoon`, `test_morning`). Default is all four.
   - `defaultPreset`, `defaultBudget`, `currency` (optional).
   - `banners` (optional): per-match fascia ribbons (`event`, `city`, `teams`, `gradient`, `textColor`) painted across the KMK, MCC, skybridge, and C–K hospitality balcony noses.
   - `booking` (optional): adds a button to the seat card. `seller` and `url` (their seat map); `sectionUrls` for links that open on a particular stand, or one hospitality box (key `I-box-2`); `opensOn`, the section `url` opens on; `ticketsParam` if they read the ticket count from the address. On District the stand is part of the address, so choose each stand there and copy the link. `seat_count` is undocumented, so check it for each new match.
3. Register it in `src/v2/matches/index.ts`. The first entry is the default.
4. Open the app with `?match=<id>`.

The budget slider range, the Price colour bands and the legend are derived from the prices you give, so no other file needs to change.

## District links

Every show has its own address, with a separate id for each stand and box. Open each one on District and copy the address bar; `bbl-2026-opener.ts` has helpers for seat maps (`/seats/`) and free-seating areas (`/details/`). Collect them by browsing the site normally, not by scripting its APIs. Give every section and box you price a link: a test checks this for the default match.

## What is not match-specific

Every row and seat of the numbered sections (`src/v2/seatPlan.ts`), stand geometry (`src/data/chepaukData.ts`), photo-matched seat views (`src/v2/refViews.ts`), scoring and sun (`src/engine`).

## Adding another venue

Out of scope today: the layout is Chepauk's. A second venue would need its own seat plan and stand definitions behind the same `Stadium` shape.
