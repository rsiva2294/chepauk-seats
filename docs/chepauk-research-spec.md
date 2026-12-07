# M. A. Chidambaram Stadium (Chepauk, Chennai) — 3D Seat-Finder Dataset & Technical Spec

## 1. Executive Summary

Post-2023 renovation (following the March 2023 inauguration of the **Kalaignar M. Karunanidhi [KMK] Stand** and rebuilt **MCC Stand**), M. A. Chidambaram Stadium holds an official capacity of **38,200** (`Verified`: BCCI, The Hindu) across **11 active stand structures** (`C–K`, `KMK`, `MCC`, replacing the historic 12-stand `A–L` layout) and **17 gates / 65 entry points**, with **~37,000 net usable seats** after subtracting **~970 seats** obstructed by sightscreens, broadcast camera platforms, and localized pillars (`Verified`: The Hindu).

### Key Verified Discoveries

- **Exact Perimeter & Sun Orientation:** The pitch runs roughly North–South between the **V. Pattabhiraman Gate End (North: `F`, `G`, `H` along Wallajah Rd)** and the **Anna Pavilion / KMK End (South: `KMK`, `MCC`)**. Stands **`C`, `D`, `E`** sit on the **East** (Victoria Hostel Rd / Chepauk MRTS, facing West), taking harsh direct afternoon sun—which explains why `C/D/E Lower` tickets are roughly half the price of **`I`, `J`, `K` Lower** on the **West** (Bells Rd, facing East), which shift into shade for 2:00 PM / 3:30 PM starts.
- **Field & Bowl Geometry:** Standard **20.12 m (22 yd)** pitch; static boundaries are **68.58 m** square and **65.83 m** straight, stretching to **70–75 m straight / 65–70 m square** in recent 2026 match configurations. Reconstructed `C–K` stands use a **36° seating gradient**, two-column **28–30 m transfer-girder spans** eliminating most bowl pillars, **Saint-Gobain Sheerfill II PTFE quad-conical tensile roofs** (`70%` solar reflectance) over all nine `C–K` stands, and intentional horizontal/vertical wind gaps (with lower-height western stands) to funnel the Bay of Bengal sea breeze.
- **Row, Box & Gate Ground Truth:** Rows are **alphabetical (`A` at the front, progressing upward/backward)** in both Lower and Upper tiers. **82 hospitality boxes** (`54` across `C–K` mid-tier + `2` `F Lower` boxes + `18` `KMK Level 3` boxes + `8` `MCC Level 3` boxes), plus `H Hospitality Lounge I & II`, `G Level 1`, a **200-seat A/C Media Box**, and wheelchair-accessible seating in **`I Lower`**. Gates **1–17** progress counter-clockwise around the bowl, with **Chepauk MRTS** just **54 m (~1 min walk)** from eastern Gates 4–7 and **Government Estate Metro** **1.4 km (~20 min walk)** away.
- **Critical Fan Sightline Ground Truth:** Lower-tier perimeter metal grills obstruct **Rows A–J** across `C–K`; Upper-tier front safety railings impede **Rows A–C**; **`J Upper`** has a verified blind spot to the giant video screen; **`G Upper`** is rated the best-value bowler's-arm view (avoiding the broadcast camera shed); and **`KMK Terrace`** draws heavy criticism for cramped knee-to-back legroom despite its high ticket price.

### Remaining Data Gaps

- **Exact Pitch Compass Bearing & Sub-Meter Pitch Center (`Unknown`):** Centroid is `13.06278° N, 80.27944° E`, but true-North pitch azimuth and exact 4 LED floodlight tower coordinates/heights should be digitized from georeferenced satellite imagery or OSM `relation/60961`.
- **Exact Vertical Elevations & Roof Overhangs (`Unknown`):** Tier start/end heights (m above pitch), KMK/MCC rake angle, roof canopy overhang depth, and sightscreen width/height need visual calibration against the reference media.
- **Exact Per-Tier Seat Counts, Row Maxima & Numbering Direction (`Unknown`):** Clockwise vs. counter-clockwise seat numbering direction and exact seats per bay require booking seat-map calibration. *Since answered for the sections District sold on 7 December 2026: see [district-seat-data.md](district-seat-data.md).*
- **Complete Seasonal Sponsor-to-Stand Map (`Unknown`):** Sponsors rotate seasonally (e.g., District IPL E-Guide shows Etihad Airways, British Empire, Equitas Bank, Astral Pipes, FedEx, Rayzon Solar, Gulf Pride).

## 2. Scoring Formula Summary

$$\text{Score}(s, t) = \text{clamp}\!\Big(0.30\,S_{\text{angle}} + 0.25\,S_{\text{elev}} + 0.20\,S_{\text{dist}} + 0.15\,S_{\text{comfort}}(t) + 0.10\,S_{\text{cval}} - P_{\text{obstruct}} - P_{\text{glare}}(t),\; 0,\; 100\Big)$$

- **Obstruction Rules:** Lower Tier `A–J` (`C–K`): `-25` to `-35` pts (perimeter grill/walkway); Upper Tier `A–C` (`C–K`): `-15` pts (front safety rail); `G Upper` camera shed occlusion: `-30` pts; `J Upper` scoreboard blind spot: `-8` pts.
- **Sun & Glare Rules:** Night match (`7:30 PM IST`): `0` penalty; Afternoon match (`2:00 PM / 3:30 PM IST`): `-25` pts unshaded direct sun (`C/D/E Lower`) + `-10` pts glare if within `35°` of sightline; Morning Test (`9:30 AM IST`): mirror onto unshaded `I/J/K Lower`.

## 3. WebGL / Three.js Performance Blueprint

- **Draw-call & triangle budgets:** `< 50` draw calls, `< 500,000` triangles on mobile; batch stands into `InstancedMesh` / `InstancedMesh2`.
- **3-stage LOD:** LOD 0 (Bowl merged risers, 0 individual seat meshes) -> LOD 1 (Instanced 6–12 tri seat proxies for active/visible stands) -> LOD 2 (First-person seat view + calibrated FOV).
- **Picking:** Hierarchical section volume raycast at bowl zoom -> active stand instance raycast / BVH when zoomed in.
