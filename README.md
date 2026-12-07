# Chepauk Seat Finder

See the view from a seat at **M. A. Chidambaram Stadium (Chepauk), Chennai** before you book it. A fan-made 3D model that runs in your browser.

> 🏏🔥 **The Big Bash League comes to Chepauk for the first time:** the season opener, Melbourne Renegades v Perth Scorchers, on **Saturday 12 December, 2:40 PM IST**.

**[Try it](https://chepauk.nammamap.in)** · [Watch the drone tour](https://chepauk.nammamap.in/?tour) · [Help improve it](#how-you-can-help)

[![3D model of Chepauk stadium under floodlights](public/og-image.jpg)](https://chepauk.nammamap.in)

## This is a work in progress

We couldn't find an official seat layout for the stadium. Rows and seat numbers come from the seat map in the District booking app for the 12 December 2026 match. That leaves gaps:

- MCC and KMK Lower were greyed out as sold out, so their real layout is unknown.
- The size and seat count of hospitality boxes are estimates.
- Seat numbers have only been spot-checked against District's map.
- The views come from a 3D model, not photos, so pillars, grills and railings may be wrong or missing.

Details are in [Seat data](docs/district-seat-data.md).

## What you can do with it

- Fly into a seat and look around.
- Type your stand, row and seat number to check a ticket.
- Colour the stadium by view quality, price, or sun and shade.
- Compare a night game with afternoon and morning starts.
- Find the best seats together within your budget.
- Open District's page for the stand you are looking at.

## How you can help

**No coding needed.** If you've been to Chepauk, or have a ticket:

- [Tell us a view looks wrong](https://github.com/rsiva2294/chepauk-seats/issues/new?template=view.yml)
- [Tell us a seat is in the wrong place](https://github.com/rsiva2294/chepauk-seats/issues/new?template=seat.yml)
- If you know where to find an official seating plan, [open an issue](https://github.com/rsiva2294/chepauk-seats/issues/new) and point us to it.

**If you write code** (React, TypeScript, Three.js):

- Make the stadium geometry more accurate.
- Improve the view and obstruction scoring.
- Make it run better on low-end phones.

Start with [Contributing](CONTRIBUTING.md) and the [developer guide](docs/developer-guide.md).

## Run it locally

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
- Not affiliated with District, the TNCA or any team.
- Prices and sections are a fixed snapshot for one match. There is no live ticketing or availability; booking buttons only link to the seller's site.
- All 3D geometry and textures are generated in code. Third-party reference photos and renders are not part of this repository.
