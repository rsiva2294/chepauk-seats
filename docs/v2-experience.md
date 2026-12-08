# The seat-first experience

What the app does for a visitor. For how it is built, see the [developer guide](developer-guide.md).

## Flow
1. **Plan:** tickets (1-6), budget per ticket, "pitch purist" vs "boundary action", match time (sun/shade).
2. **Find my best seats:** best run of adjacent on-sale seats in one row and block, within budget. Price breaks ties between equal scores.
3. **Explore the bowl:** view-quality, price, or sun and shade colouring; hover for seat details; click to pick a group of adjacent seats.
4. **Seat's-eye view:** fly to the seat at eye height, drag to look around, scroll to zoom, arrow keys to move one seat or row.

## Booking

When a match has a seller configured, the seat card has a button that opens the seller's page for that stand or box, with the ticket count filled in. The app cannot select a seat there, so the card says which row to look for.

## Data
Rows, seats and aisles are the venue layout (`seatPlan.ts` and `seats.ts`, from `docs/district-seat-data.md`; 34,189 seats including boxes and hospitality lawns, about 410k triangles). Prices and which sections are on sale come from a match config (`src/v2/matches`, see `docs/adding-a-match.md`). There is no seat availability or live pricing anywhere: the app shows what the view and the price are, not what is booked. The spectators in seat view are decorative. Sections a match does not price (MCC, KMK Lower, G Level 1, most boxes) are drawn muted.

Third-party reference photos (`public/photos/`) and commercial 3D/aerial research media (`docs/reference/`, `docs/drone-frames/`) are excluded from public version control via `.gitignore`. If a seat-view photo is not present locally, the UI hides the photo comparison panel automatically.

## Check a specific seat

For a seat spotted on the seller's map before booking, or one already booked. Open "Check a specific seat" in the planner, choose the stand and row and type the number; the camera flies to that seat. It covers numbered seating only, not boxes or the lawn. Rows and seat numbers follow District's seat map; where a seat sits within the 3D stand is still an estimate. A number past the end of a row shows the last seat and says so.
