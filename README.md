# Chepauk Seat Finder

An interactive 3D stadium explorer, solar-shade analyzer, and cricket seat-quality guide for **M. A. Chidambaram Stadium (Chepauk), Chennai**. Built with React, TypeScript, and Three.js.

**Try it: [chepauk.nammamap.in](https://chepauk.nammamap.in)**

## Features

- **Full 11-Stand 3D Bowl (`36,121` parametric seats):** Models Chepauk's 11 stands (`G, F, E, D, C, KMK, MCC, K, J, I, H`) with merged static concrete/steel/glass architecture, PTFE scalloped canopies, radial aisle handrails, perimeter fence, sightscreens, floodlight towers, and surrounding Wallajah Rd / Chepauk MRTS context.
- **Bowl Overview + First-Person Seat View:** Orbit the bowl in **View quality**, **Price**, **Sun & shade**, or **3D look** (realistic seat colors), then fly into any individual seat at calibrated eye height with keyboard (`← → ↑ ↓`, `Esc`) and mouse look-around.
- **2-Tier Seat LOD:** Keeps Bowl Overview at 12-triangle seat proxies (about `433,000` triangles for smooth performance) while upgrading nearby seats in Seat View (and the closest stand in `3D look`) to molded L-shaped chairs with dark steel pedestal legs.
- **Solar & Glare Simulation:** Evaluates True-North Chennai sun angles across `7:30 PM` IPL night, `3:30 PM` IPL afternoon, `2:00 PM` ODI afternoon, and `9:30 AM` Test morning presets—checking roof overhangs, box recesses, and opposite-bowl shadows.
- **Cricket Seat Scoring Engine (`0–100`):** Scores angle preference (`Purist` bowler's-arm vs `Square action`), vertical elevation, pitch distance, breeze/legroom comfort, SGSA C-value sightlines, and Chepauk-specific obstructions (lower A–J perimeter grills, upper A–C railings, `G Level 1` sightscreen, `G Upper` camera shed, `J Upper` scoreboard blind spot, and `KMK Terrace` legroom).
- **Check a Specific Seat:** Type a stand, row and seat number from the seller's map and fly to it.
- **Booking Links:** Open the seller's own page for the stand or box you are looking at.
- **Adjacent Group Finder & Match Configs:** Finds best adjacent on-sale seat blocks within your budget and supports custom fixtures via URL query (`?match=<id>`).

## Quick Start

Needs Node 22.12 or newer.

```bash
npm ci
npm run dev
```

Then open `http://localhost:5173/`.

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm test` | Run the tests |
| `npm run check` | Everything CI runs: format, lint, tests, type-check, build |
| `npm run build` | Create the production bundle in `dist/` |
| `npm run preview` | Serve the production bundle locally |

## Documentation

| Document | Contents |
|---|---|
| [Developer guide](docs/developer-guide.md) | Architecture, concepts, common tasks, testing, deployment |
| [What it does](docs/v2-experience.md) | The experience from a visitor's side |
| [Adding a match](docs/adding-a-match.md) | Add a fixture and its price list |
| [Research spec](docs/chepauk-research-spec.md) | Stadium geometry and scoring rationale |
| [Architecture rationale](docs/architecture-rationale.md) | Why the rendering works the way it does |
| [Seat data](docs/district-seat-data.md) | Where rows, seats, boxes and prices come from |
| [Contributing](CONTRIBUTING.md) | How to propose changes |

## Hosting (maintainers)

The [licence](LICENSE) does not allow others to host a copy. For maintainers, a sample Firebase configuration template is included in `.firebaserc.example` alongside `firebase.json`:

```bash
cp .firebaserc.example .firebaserc
# edit .firebaserc with your Firebase project ID
npm run build
firebase deploy
```

## Disclaimer & Licence

- **Source-available, not open source.** You may read the code, run it locally and send contributions, but not redistribute it, host your own copy or reuse it elsewhere. See the [licence](LICENSE).
- Made by [Sivakaminathan Muthusamy](https://sivakaminathan.in/).
- All 3D stadium geometry and textures are generated procedurally in Three.js. Ticket prices and section inventories in [`src/v2/matches/`](src/v2/matches/) are static display-only snapshots. There is no live ticketing or availability; booking buttons only link to the seller's site. This project is not affiliated with District, the TNCA or any team.
- Third-party reference photos and commercial research renders are excluded from this repository.
