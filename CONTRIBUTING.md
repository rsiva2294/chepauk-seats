# Contributing to Chepauk Seat Finder

Thank you for contributing! Here is how to get set up locally and keep changes clean and performant.

## Terms

This project is source-available, not open source: see the [licence](LICENSE). By opening a pull request you agree to section 3 of it. You confirm the work is yours to submit, and you allow the project owner to use, change, distribute and relicense it. You keep the copyright in what you wrote.

## Local Development

```bash
npm ci
npm run dev
```

Open `http://localhost:5173/`. The [developer guide](docs/developer-guide.md) covers the architecture, commands and testing.

## Common Contributions

### Adding or Updating a Match Fixture
Match fixtures are data-only configurations under [`src/v2/matches/`](src/v2/matches/). See [`docs/adding-a-match.md`](docs/adding-a-match.md) for the exact steps to add a fixture and test it via `?match=<id>`.

### Tuning 3D Architecture, Sun, or Scoring
- **Geometry & Performance Budget:** Keep total baseline Bowl Overview seat geometry below `500,000` triangles (`vitest` enforces this in `src/v2/__tests__/seats.test.ts`). Merge repeated static meshes by material in `src/v2/scene/architecture.ts` instead of creating thousands of draw calls.
- **Coordinate System:** All Three.js geometry, solar rays, and entry gate bearings use True-North clockwise polar coordinates (`0°` = North `G` Stand / `-Z`, `90°` = East `D` Stand / `+X`, `180°` = South `KMK` Stand / `+Z`, `270°` = West `J` Stand / `-X`) via `polarToWorld()`.
- **Scoring & Obstructions:** Keep seat-view scoring rules grounded in documented venue geometry in `src/data/chepaukData.ts` and `src/engine/scoring.ts`.

## Pull Request Guidelines

1. Run `npm run check` and make sure it passes. If you changed the 3D scene, look at it in the browser too.
2. **Do not commit third-party copyrighted assets** (stadium photography, commercial 3D renders, drone screenshots, or booking-site UI captures) or local environment configs (`.firebaserc`, `.env*`).
3. Keep PR descriptions concise and explain the visual or scoring change you verified.
