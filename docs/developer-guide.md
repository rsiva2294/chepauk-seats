# Developer guide

How the app is put together and how to change it safely. For a feature overview see the [README](../README.md).

## Setup

Needs Node 22.12 or newer (`.nvmrc` pins 22).

```bash
npm ci
npm run dev        # http://localhost:5173
npm run check      # everything CI runs: format, lint, tests, type-check, build
```

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server with hot reload |
| `npm test` / `npm run test:watch` | Vitest, once or on change |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint (TypeScript and React hooks rules) |
| `npm run format` / `npm run format:check` | Prettier, write or verify |
| `npm run build` | Type-check, then bundle into `dist/` |
| `npm run preview` | Serve the built bundle |

The app is entirely client-side: no server, database or API keys. The one optional setting is the analytics id below.

## Architecture

Three layers. Dependencies point downwards only: the engine knows nothing about three.js or React.

```mermaid
flowchart TD
  UI["React UI<br/>src/v2/V2App.tsx, src/v2/ui"] --> Scene["3D scene<br/>src/v2/scene"]
  UI --> Model["Seat model and matches<br/>seats.ts, insight.ts, matches/"]
  Scene --> Model
  Model --> Engine["Scoring and sun<br/>src/engine"]
  Engine --> Data["Venue data<br/>src/data/chepaukData.ts"]
```

| Path | Responsibility |
|---|---|
| `src/data/chepaukData.ts` | Stand angles, tier geometry, roofs, gates, floodlights, kick-off presets, fan videos |
| `src/types/stadium.ts` | Shared types |
| `src/engine/solar.ts` | Sun position for Chennai and per-seat shade/glare |
| `src/engine/scoring.ts` | The 0-100 seat score, warnings and highlights |
| `src/engine/stadiumLayout.ts` | Polar-to-world maths, row labels, C-value |
| `src/v2/seats.ts` | Builds sections and every seat for a match; F Stand lower boxes (`LOWER_BOXES`) |
| `src/v2/seatPlan.ts` | Where the seats and aisles are in each numbered section |
| `src/v2/insight.ts` | Whole-stadium scoring, verdict text, adjacent-seat search, seat stepping |
| `src/v2/match.ts`, `matches/` | Match configuration, price bands, budget range, booking links |
| `src/v2/scene/` | Everything three.js (below) |
| `src/v2/ui/` | React components, hooks and pure UI calculations |
| `src/v2/crowd.ts`, `skyPalette.ts`, `palette.ts` | Spectators, sky colours, seat colours |
| `src/v2/tour.ts`, `ui/TourApp.tsx` | The scripted fly-through |
| `src/v2/gates.ts`, `refViews.ts` | Nearest entry gate; camera presets matched to reference photos |

### Scene modules

| File | Contents |
|---|---|
| `stadiumScene.ts` | `StadiumScene`: renderer, camera, input, flights, bowl and seat view. The only class the UI talks to |
| `architecture.ts` | Stands: slabs (used for picking), aisles, rails, hospitality levels, roofs |
| `seatInstances.ts` | Instanced seats, detailed-chair level of detail, seat colouring |
| `field.ts`, `exterior.ts`, `landmarks.ts`, `surroundings.ts` | Turf, oval rope and pitch; outer walls, South pavilion, Gate 3 concourse and signs; floodlights and corner screens; city, sea and straight MRTS railway |
| `sky.ts`, `atmosphere.ts` | Sky dome; how the sun position changes lights and materials |
| `picking.ts`, `dispose.ts`, `geometry.ts`, `textures.ts` | Helpers |

## Core concepts

### Coordinates

Bearings are degrees clockwise from true north. In world space `+X` is east, `+Y` is up and `-Z` is north; the pitch centre is the origin and units are metres. Always convert with `polarToWorld(radius, bearing, height)`.

Stand G is centred on north and crosses 0°, so its `endDeg` is greater than 360. Normalise angles before comparing them.

### Sections and seats

A section id is `<stand>-<tier>`, for example `C-lower`, `KMK-upper` or `I-box`. The one exception is `F-lowerbox`, the extra boxes behind F Lower. A single box is `<section id>-<box number>`, such as `I-box-2`.

Numbered sections take every row and seat position from `seatPlan.ts` (see [district-seat-data.md](district-seat-data.md)). Boxes, the lawn and unsold sections are filled evenly from `STAND_DEFINITIONS`, or from `LOWER_BOXES` for `F-lowerbox`.

### The seat plan

Each row is a string of unbroken runs, `'0+32 55+31 98.4+9'`: every run is `start+count`, with `start` in seat widths from the low-bearing end of the stand (the spectator's right). Rows are listed front to back.

- Seat 1 is on the spectator's left, and numbers run on across aisles.
- Rows are lettered from A, then AA, AB and so on. `frontRows` names any rows in front of A.
- `planAisles` finds the aisles (places where no row has a seat), so the stairs and handrails in 3D line up with the seats.
- A seat's `blockIndex` is its run within the row. Groups of adjacent seats never cross runs.

Gaps in a plan are real: sold seats were counted too, so a notch is a place with no seats.

### Hospitality boxes

Box numbers follow District's map. Upper-level Box 1 is at the high-bearing end of its stand; `F-lowerbox` counts the other way, from beside the Media room. The size and height of the F lower boxes are estimates.

### Booking links

`bookingLink` in `match.ts` returns the seller's page for a section or a single box, using `booking.sectionUrls`, and falls back to `booking.url`. It can open a stand but never a seat. The links belong to one show, so each match needs its own (see [adding-a-match.md](adding-a-match.md)).

`buildStadium(match)` returns all seats, plus lookups by section and row. A seat's `index` is also its instance index in the 3D mesh and its position in the score and colour arrays. Keep those three in step.

### Score

`scoreSeat` computes:

```text
0.30 angle + 0.25 elevation + 0.20 distance + 0.15 comfort + 0.10 C-value
  - obstruction penalties - sun penalty          (clamped to 0-100)
```

Obstructions (grills, railings, camera shed, sightscreen, scoreboard) are rules in `scoring.ts`. The reasoning is in [chepauk-research-spec.md](chepauk-research-spec.md).

The sun model is deliberately approximate: it tests a ray from the seat against roof planes, the upper deck and a cylindrical outer wall. It does not use the 3D meshes, so changing the scene's geometry does not change any score.

### From state to screen

`V2App` owns all state. It recomputes scores when the preset or preference changes, then pushes changes into the scene through `StadiumScene` methods (`setAtmosphere`, `setColors`, `setPin`, `enterSeat`, ...). The scene reports back through three callbacks: `onHover`, `onPick` and `onMode`.

The scene is created once per match by `useStadiumScene` and freed on unmount.

## Chair colours

The "3D look" colours are per stand, in `palette.ts`. They are deliberately deeper than what appears on screen, and the two lit chair materials in `seatInstances.ts` have a grey base colour, because strong light washes the colours out. The swatches in `ui/Legend.tsx` are separate values, so change them together. These colours are independent of the score, price and shade colouring.

## Drone tour

`?tour` plays a scripted fly-through with captions and no other UI, for screen recording. Space plays or restarts it and Esc returns to the app. It works in wide and upright windows.

Shots are plain data in `src/v2/tour.ts`. Each has a length, an hour of the day, a seat colouring, optional captions, and a camera pose to move from and to, written as bearing, distance from the pitch and height. Add `&t=12` to the address to freeze the frame at 12 seconds while you adjust one.

## Analytics

Google Analytics 4 is off unless a production build has `VITE_GA_ID` (copy `.env.example` to `.env.local`, which git ignores). Development and tests never send anything.

| Event | When | Detail sent |
|---|---|---|
| (page view) | The app or tour loads | Google's standard visit data |
| `seat_view` | A seat view is opened | stand |
| `seat_check` | A typed-in seat is looked up | stand |
| `find_best_seats` | "Find my best seats" | tickets, budget |
| `booking_click` | The link to the seller is followed | stand |
| `color_mode` | The seat colouring is switched | mode |
| `tour_play` | The drone tour starts | none |

Advertising features are switched off in `src/v2/analytics.ts`. To see a detail such as the stand in reports, register it as a custom dimension in Google Analytics. Preview deploys use the same id, so filter by hostname.

## Layouts

There are three, chosen by media queries in `v2.css`:

| Layout | When | Behaviour |
|---|---|---|
| Desktop and tablet | default | Side panels; the colour key centres between them |
| Phone | narrow and upright | Planner and seat card are bottom sheets |
| Landscape phone | 500px tall or less | Compact side panels, one at a time |

`ui/layout.ts` repeats the same queries for the code, so change both together. Check any UI change at 360×640, 390×844, 844×390, 1024×768 and 1280×720.

## Sight lines

Nothing in front of an upper deck may rise above the line from its front row to the boundary (`sightLimit` in `scene/architecture.ts`), or it hides the pitch. After changing stand geometry, look from row A of each upper section.

## Performance rules

- The bowl view draws each seat as a 12-triangle box. A test caps this at 500,000 triangles.
- Detailed chairs are used only near the viewer, up to `MAX_NEAR_CHAIRS`.
- Merge static geometry by material, as `architecture.ts` does. Do not add one mesh per rail or beam.
- Shadows do not auto-update. After changing anything that casts one, call `shadowsDirty()`.
- Anything reachable from the scene is freed by `disposeObjectTree`. Resources held only in a field (such as a material you swap in later) must be freed in `dispose()`.

## Common tasks

| Task | Where |
|---|---|
| Add a match | [adding-a-match.md](adding-a-match.md) |
| Change rows or seats | `seatPlan.ts`, then update the expectations in `__tests__/seats.test.ts` |
| Add or tune a score rule | `scoring.ts`, with a case in `engine/__tests__/chepaukEngine.test.ts` |
| Add scenery | A builder in `src/v2/scene/`, called from the `StadiumScene` constructor |
| Add a UI control | A component in `src/v2/ui/`, state in `V2App`, styles in `v2.css` |

## Testing

| Suite | Covers |
|---|---|
| `src/engine/__tests__/` | Sun position, shade, scoring rules |
| `src/v2/__tests__/seats.test.ts` | Seat counts, row and seat labels, boxes, booking links, best-seat search, match configs |
| `src/v2/__tests__/tour.test.ts` | Shot order, fades and camera positions in the fly-through |
| `src/v2/__tests__/views.test.ts` | Camera presets, crowd limits, chair colours, gates |
| `src/v2/__tests__/logic.test.ts` | Picking, seat colouring, section list, disposal |
| `src/v2/__tests__/app.test.tsx` | UI flows in jsdom, including the seat check and booking button, with a stand-in for the 3D scene |

**Nothing tests how the 3D scene looks.** After changing `src/v2/scene/`, look at it: night and day, the "3D look" mode, a lower seat and an upper seat, then back to the bowl.

## Debugging

In development, jump to any seat from the browser console:

```js
window.__v2.view('C-lower');                      // that section's reference seat
window.__v2.view('C-lower', 0.4, 0.5, 56, 0, -0.12); // row, position, field of view, yaw, pitch
```

`?match=sample-fixture` loads the second fixture.

### Reference photos

If you have your own reference photos, put them in `public/photos/` as `<stand>-<tier>.jpg` in lower case (`c-lower.jpg`; the terrace is `kmk-terrace.jpg`). The app then shows thumbnails and a comparison panel. The folder is git-ignored: do not commit photos you do not have the right to publish.

## Deployment

`npm run build` produces a static site in `dist/`.

The static SEO stadium guide lives in `public/guide/index.html` (served at `/guide/`), alongside `public/robots.txt` and `public/sitemap.xml`. The link preview (the card shown when the address is shared) is set in `index.html`, with `public/og-image.jpg` as its picture. It names `https://chepauk.nammamap.in/`, so change those addresses if you host a copy.

For Firebase Hosting, copy `.firebaserc.example` to `.firebaserc`, set your project id, then run `firebase deploy`. `firebase.json` excludes `photos/**`.

To try a build without touching the live site, deploy it to a preview channel:

```bash
npm run build
firebase hosting:channel:deploy preview --expires 14d
```

Hashed files under `/assets` are cached for a year and everything else is revalidated, so a reload picks up a new deploy.

Vite copies everything in `public/` into `dist/`, **including local photos**. On any other host, delete `dist/photos` before uploading.

## Conventions

- Formatting is Prettier's; do not hand-format against it.
- Strict TypeScript. No `any`, no `console` in app code.
- Comments say why, or what a thing is for; not what the next line does.
- CI runs on Node 22 and 24. Dependabot proposes updates monthly.

## Known limitations

- Seat positions come from one match's seat map and may differ for another event, and prices are static snapshots. There is no in-app booking or availability; the seat card only links to the seller's seat map.
- One venue only. Another would need its own layout and stand definitions.
- The F Stand lower boxes and Media room are modelled from the seller's map, not from measurements.
- `buildStadiumArchitecture` is still one long function, and is the next candidate for splitting.
- The UI has had no formal accessibility audit.
