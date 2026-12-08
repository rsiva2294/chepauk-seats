# Architecture & Design Rationale — Chepauk Seats 3D

This document explains the architectural, mathematical, 3D rendering, and UX decisions behind **Chepauk Seats 3D**, along with the trade-offs made for Phase 1 (standalone interactive 3D/2D seat explorer without live ticketing APIs) and how the codebase is structured for future calibration or Phase 2 feeds.

---

## 1. Core Design Goal: Combining `seats.movie` UX with Cricket Stadium Physics

Inspections of **Mappls Realverse** and **`seats.movie`** highlighted two complementary lessons:
- **What `seats.movie` gets right:** Fast WebGL startup, instant switching between **`Bowl / Hall` overview** and first-person **`Seat` view**, a **synced `2D Map`**, a transparent **`0–100` Seat Quality Score** breakdown card (`YOUR SEAT`), and a **`Best Seats`** auto-picker.
- **Why a cricket stadium differs from a cinema:**
  1. **Scale:** ~38,200 seats vs. ~280 cinema seats.
  2. **360° Viewing Geometry:** There is no single front wall—watching straight behind the bowler's arm (`G`, `KMK`) is fundamentally different from sitting square of the wicket (`D`, `J`), and fans have valid personal preferences between the two.
  3. **Outdoor Solar & Wind Physics:** In Chennai, afternoon sun position determines why East `C/D/E Lower` seats are priced below West `I/J/K Lower` seats (`3:30 PM IPL` / `2:00 PM ODI`). For reference, one booking-app snapshot (USA v Netherlands, 13 Feb 2026, 7 PM) priced East Lower at ₹300 vs West Lower at ₹450, so the gap is match-dependent, not a fixed ratio.
  4. **Chepauk-Specific Obstructions:** Perimeter metal grills (`C–K Lower` rows `A–J`), upper safety railings (`A–C`), the `G Upper` broadcast camera shed, the `J Upper` scoreboard blind spot, and cramped `KMK Terrace` legroom matter far more to fans than raw radial distance alone.

---

## 2. Tech Stack & Rendering Decisions

### Why Imperative Three.js (`StadiumScene`) Instead of Unity WebGL or R3F
- **Why not Unity WebGL:** Compiled Unity bundles (`.data` + `.wasm`) are heavy for mobile browsers, opaque to DOM overlays, and slow to connect to dynamic React filter/scoring state.
- **Why direct `three` inside a thin React wrapper (earlier `Chepauk3DView.tsx`, now [`V2App.tsx`](../src/v2/V2App.tsx)):**
  - Avoids React version peer-dependency coupling while keeping 100% deterministic lifecycle control (`dispose()`).
  - Enables direct GPU buffer updates when recoloring all seats across `Score`, `Sun & Shade`, `Stand Tiers`, and live filters in a few milliseconds per preset/filter toggle.
  - Supports two completely distinct camera controllers in one canvas (`bowl` mode vs `seat` mode):
    - **`bowl` mode:** `OrbitControls` with damping and polar bounds (`maxPolarAngle = Math.PI * 0.485`) + raycasting against stand meshes.
    - **`seat` mode:** Disables `OrbitControls`, smoothly eases position/target/FOV to `(seat.x, seat.eyeY, seat.z)`, and handles custom yaw/pitch look-around.

### Why Instanced Seats (`12`–`24` Triangles per Seat) Instead of a Static `.glb`
- **Data-linked parametric seats vs. baked `.glb`:** A static exported `.glb` stadium cannot easily expose per-seat IDs, row labels (`A` to `AD`), hospitality box numbers (`1–6`, `1–8`, `1–18`), or eye-level camera coordinates for dynamic filtering. Generating seats in code ([`seats.ts`](../src/v2/seats.ts), from [`seatPlan.ts`](../src/v2/seatPlan.ts)) guarantees every rendered seat maps `1:1` to a `SeatRecord` in memory.
- **Mobile GPU budget (`< 50` draw calls, `< 500k` triangles):**
  - Each baseline v1 seat used `createSeatGeometry()` (`24` triangles per seat across `11` stand `InstancedMesh`es = `478,224` triangles), while v2 models all `34,189` layout seats using 12-triangle box proxies (`410,268` triangles) plus a near-field LOD swapping nearby seats to molded L-chairs.
  - Stand parameters live cleanly in [`STAND_DEFINITIONS`](../src/data/chepaukData.ts) without tying UI or scoring logic to raw mesh files.

### Why Physical Obstructions & Landmarks Are Modeled Geometrically
Rather than treating obstructions purely as text labels, [`stadiumScene.ts`](../src/v2/scene/stadiumScene.ts) and [`architecture.ts`](../src/v2/scene/architecture.ts) build them in 3D space so users *see* the trade-off in `Seat View`:
- **Perimeter Metal Grill (`C–G` & `I–K` Lower front):** A `1.6 m` steel picket fence rings the lower seated bowls at `73.4 m`, leaving `H Lower Lawn` (with a low club fence), the `G` sightscreen plaza, and the South `KMK`/`MCC` pavilion apron open with Home/Away player dugouts flanking the South sightscreen.
- **Upper Safety Railings:** An open rail about `1 m` high sits along the front lip of `C–K Upper`, appearing at the bottom edge of `Upper A–C` views.
- **PTFE Quad-Conical Roofs (`C–K`) & Pavilion Roof (`KMK`/`MCC`):** Placed at `roofHeightM = 43.5 m` for `C–K` and `39.0 m` for `KMK`/`MCC` with per-stand mast peak counts (`KMK: 5`, `MCC: 2`, `C–K: 3`), diagonal V/Y-outrigger struts, and `castShadow = true` so roof peaks and overhangs physically shadow the upper bowl during afternoon renders.
- **Key Orientation Landmarks & Surroundings:** `20.12 m` clay pitch with creases and stumps, `27.43 m` (`30-yard`) fielding circle, oval `70 m × 66 m` boundary rope, `4` LED floodlight towers (`FL-NE`, `FL-SE`, `FL-SW`, `FL-NW`), compact NW (`315°`) & SW (`225°`) corner video screens, wide North (`22 m`) & South (`18.5 m`) sightscreens sitting on flat pale-concrete plazas (`G` open North sightscreen apron with matte charcoal-black Level 1 backing wall; `KMK` `172°–196°` open Pavilion forecourt, green perimeter verge, and `143°–172°` East VIP seating wing), `H Lower Lawn` flat turf terrace with outdoor patio tables and cantilevered yellow `H Hospitality Lounge I & II` awnings, `KMK Lower` Home/Away dugouts, South `KMK` Pavilion, heritage `MCC` 2-storey clubhouse (veranda with pitched terracotta roof & central clock gable, Level 2 window gallery, single 8-box Level 3 balcony, white-picketed lawn, red-brick annex & `KMK`–`MCC` skybridge), horizontal canopy mast tie-beams, per-match configurable fascia banners (`MatchConfig.banners`), `Gate 3` SE concourse portal, `G Upper` broadcast camera shed, and the straight N–S East MRTS viaduct, Buckingham Canal, Chepauk Station barrel vault, NE swimming pool, and Marina Beach coastline.

---

## 3. Unified Compass Coordinate System & Solar Shade Engine

### True-North Polar Convention
Every 3D mesh and solar ray shares one coordinate convention defined in [`polarToWorld()`](../src/engine/stadiumLayout.ts):
- `0°` = North (`-Z`, Wallajah Rd / `G` Stand)
- `90°` = East (`+X`, Victoria Hostel Rd / `D` Stand / Chepauk MRTS)
- `180°` = South (`+Z`, `KMK` & `MCC` Pavilion)
- `270°` = West (`-X`, Bells Rd / `J` Stand)

Using a single compass convention ensures that rotating the sun vector in `solar.ts` moves the **3D `DirectionalLight` shadows** and the **per-seat shade colouring** together.

### Dual-Layer Solar Calculation (Fast CPU Raycast + GPU Shadow Map)
- **Solar Position ([`computeChennaiSunVector()`](../src/engine/solar.ts)):** Computes solar altitude and clockwise True-North azimuth for Chepauk (`13.06278° N, 80.27944° E`) with IST longitude correction relative to `82.5° E` (`~8.9 min`).
- **Analytic Per-Seat Shade Test ([`evaluateSeatSunExposure()`](../src/engine/solar.ts)):** Instead of running expensive GPU shadow-readbacks for thousands of seats, each seat casts an analytic ray toward the sun vector `(dirX, dirY, dirZ)` checking:
  1. **All stands' roof canopies** (crucial: checking adjacent stands as well as the seat's own stand prevents artificial sun leaks through narrow `2°` wind gaps between neighboring PTFE canopies when the sun hits at an oblique angle).
  2. **Recessed A/C Boxes & Upper-deck overhangs** over back Lower rows.
  3. **Opposite stadium bowl wall (`r ≈ 112 m, y ≈ 39.5 m`)** for low-angle morning/late-afternoon sun.
- **Glare Detection:** Even when overhead shade protects a seat's body, low-altitude sun (altitude `< 34°`) within `< 26°` of the seat-to-pitch sightline is flagged as `partial_glare`, while unshaded seats within `< 38°` take an additional glare penalty.

---

## 4. Cricket Seat-Quality Scoring Formula

Implemented in [`scoreSeat()`](../src/engine/scoring.ts):

$$\text{Score}(s, t) = \text{clamp}\!\Big(0.30\,S_{\text{angle}} + 0.25\,S_{\text{elev}} + 0.20\,S_{\text{dist}} + 0.15\,S_{\text{comfort}}(t) + 0.10\,S_{\text{cval}} - P_{\text{obstruct}} - P_{\text{glare}}(t),\; 0,\; 100\Big)$$

Key domain choices in the formula:
1. **Dual Viewing Profiles (`purist` vs. `square`):** Cricket has two valid ways to watch a match—straight behind the bowler's arm (`α ≈ 0°`) to track seam/swing, or square of the wicket (`α ≈ 70°`) to judge boundary hits and run-outs. A toggle switches `S_angle` smoothly between them without distorting distance, elevation, or shade.
2. **Cricket-Calibrated Distance Decay:** `S_dist` stays `100` inside `85 m`, falls to `55` at `125 m`, and reaches `0` at `160 m`—tighter than football stadium limits (`190 m`) because a cricket ball is far smaller.
3. **Inner-Circle Referenced C-Value:** In [`computeSeatCValueMm()`](../src/engine/stadiumLayout.ts#L29-L39), SGSA/FIFA sightline clearance (`C`) is calculated relative to the 30-yard fielding circle (`radiusM - 27.43 m`, clamped `>= 12 m`) using physical tier riser/tread dimensions so steep upper tiers and hospitality boxes are not artificially penalized by looking steeply down at the nearest perimeter rope.
4. **Chepauk-Specific Rule Penalties:**
   - `C–K Lower` rows `A–J` perimeter grill: `-35` (`A–C`), `-30` (`D–F`), `-25` (`G–J`), excluding the free-seating `H Lower Lawn` hospitality terrace
   - `C–K Upper` rows `A–C` safety rail: `-15`
   - `G Level 1` sightscreen proximity: `-22`
   - `G Upper` center front-mid broadcast camera shed (`isMediaOrCameraZone`): `-30`
   - `J Upper` giant video scoreboard blind spot: `-8`
   - `KMK Terrace` cramped knee-to-back legroom: `-15` comfort adjustment
   - Ideal vertical viewing elevation plateau spans `11°–26°`, crediting mid-level hospitality boxes (`~11.4°`) alongside upper tiers without penalizing them relative to steep rafters.

---

## 5. Edge Cases Caught During Browser Verification

The notes in this section are history: several of the files and views they mention no longer exist.

### v1 Sync Notes (Historical)
- The initial v1 prototype explored synced 3D + 2D radial SVG maps (`App.tsx`, `Chepauk2DMap.tsx`, `SeatDetailPanel.tsx`) before v2 focused directly on the seat-first 3D experience (`V2App.tsx`).

### Issues Found & Fixed via Live Chrome Verification
1. **2D-to-3D `Seat View` Camera Desync:** Clicking a seat in `Best Seats` while on the `2D Radial Map` switched `viewTab` back to `'3d'` and set `cameraMode='seat'`, but because `Chepauk3DView` mounted fresh, the initial `prevCameraModeRef === cameraMode` check skipped calling `setCameraMode('seat')`. Fixed by applying initial `updateVisualState()` and `setCameraMode('seat', selectedSeat)` immediately on mount.
2. **Roof Gap Ray Leak (`G Upper Row J`):** Default `Seat 10` near `G`'s western edge shot its `3:30 PM` sun ray through the `2°` gap between `G` and `H` roofs while the rest of `G Upper` was shaded. Fixed by testing solar rays against *all* stands' roof canopies in `solar.ts` and centering the default seat on `G Upper Row J Seat 26`.
3. **3D Structural Polish:** Raised outer drum back walls (`stand.roofHeightM = 43.5 m`) so steep `I/J/K Upper` back rows no longer peeked through the rear wall, and recessed the floodlight masts `1.5 m` behind the LED panels so the mast tops never clipped through the lamp faces.
4. **Console & Accessibility Hygiene:** Added an inline SVG favicon (eliminating the `/favicon.ico` 404) and proper `<label htmlFor="stand-search">` / non-form `<span>` labels (achieving zero Chrome DevTools console errors and zero accessibility issues).

---

## 6. Known Phase 1 Boundaries & Path to Phase 2

| Layer | Phase 1 Status | How to Upgrade Later |
| :--- | :--- | :--- |
| **Stand Sectors, Tiers, Boxes & Gates** | Verified against TNCA/BCCI layout & 3 maps | Ready as-is |
| **Row Counts & Seat Numbers** | Counted from District's seat maps: row labels, seats per row, aisles and gaps. Their position within the 3D stand is estimated, and another event's map could differ. | Update `src/v2/seatPlan.ts` |
| **Roof Overhang & Tier Elevations** | Calibrated to `36°` gradient & fan reports | Fine-tune per stand using photogrammetry against the linked YouTube reference videos |
| **Live Availability & Pricing** | Intentionally omitted (Phase 1) | Plug a partner/ticketing feed into the seat model (`seats.ts`) and `V2App.tsx` without touching the 3D or scoring engines |
