# Chepauk seat data from the District booking flow

Source: District (district.in) seat maps for "Big Bash League | Opening 2026 | Melbourne Renegades vs Perth Scorchers | 12th Dec" at MA Chidambaram Stadium, read on 2026-12-07. Each stand's whole chart was captured and the dots counted by image analysis (sold and available alike). The result is [`src/v2/seatPlan.ts`](../src/v2/seatPlan.ts), which records where every run of seats sits in every row.

## Seated sections

| Section | Price (₹) | Rows (front to back) | Seats in front row | Seats |
|---|---|---|---|---|
| C Lower | 1,500 | 30 (A to AD) | 72 | 2,380 |
| D Lower | 1,500 | 30 (A to AD) | 65 | 2,220 |
| E Lower | 1,500 | 30 (A to AD) | 72 | 2,387 |
| F Lower | 1,500 | 29 (A to AC) | 61 | 1,154 |
| I Lower | 2,500 | 29 (A to AC) | 73 | 2,345 |
| J Lower | 2,500 | 29 (A to AC) | 66 | 2,121 |
| K Lower | 2,500 | 29 (A to AC) | 73 | 2,251 |
| C Upper | 2,000 | 14 (A to N) | 59 | 897 |
| D Upper | 2,000 | 14 (A to N) | 62 | 901 |
| E Upper | 2,000 | 14 (A to N) | 59 | 902 |
| F Upper | 1,500 | 27 (A to AA) | 60 | 1,903 |
| G Upper | 1,500 | 25 (A to Y) | 70 | 1,776 |
| H Upper | 1,500 | 27 (A to AA) | 61 | 1,915 |
| I Upper | 2,000 | 27 (A to AA) | 57 | 1,902 |
| J Upper | 2,000 | 27 (A to AA) | 59 | 1,910 |
| K Upper | 2,000 | 27 (A to AA) | 59 | 1,909 |
| KMK Terrace | 3,500 | 20 (AB to R) | 29 | 2,612 |
| KMK Lower | 12,500 | 9 (A to I) | 126 | 1,102 |

Total: 32,587 seats across 18 seated sections. MCC appears on the map greyed out, which its key labels "Sold out". KMK (Lower) was greyed out on 7 December and on sale on 9 December; its chart was counted from screenshots on 9 December: ten blocks, of which the two end blocks are 7 seats wide (rows A to G) and rows H and I of the second block have 12 seats. Its seat numbering has not been checked on District. H Lower is only sold as the Lawn.

## How District labels seats

- The bottom bar of each chart reads "GROUND THIS WAY" or "PITCH THIS WAY", so the bottom row is the front.
- Rows run A at the front and continue past Z as AA, AB, AC, AD.
- KMK Terrace is the exception: some of its blocks have two rows in front of A, labelled AA and then, nearest the ground, AB.
- F Lower has a block set behind the other two, which continues their lettering from O.
- Seat 1 is at the right-hand end of the chart, which is the spectator's left when facing the pitch. Numbers run on across aisles.

Checked on District's own map: D Lower row A (1 to 65), D Upper row E (seats 66 and 67), KMK row AB (seat 23), and the row letters of F Lower, KMK, G Upper and H Upper. Other stands follow the same rules but were not checked seat by seat.

## Hospitality and free seating

Free seating, so no grid.

| Section | Price (₹) |
|---|---|
| F Hospitality Lower Box I | 6,000 |
| I Hospitality Box 2 / 3 / 6 | 9,000 |
| J Hospitality Box 1 / 4 / 6 | 9,000 |
| F Hospitality Upper Box 1 / 6 | 10,000 |
| H Hospitality Box 1 / 6 | 10,000 |
| H Lower Lawn | 15,000 |

District listed 29 sections on 7 December: the 17 seated ones above, 11 hospitality boxes and the lawn. E Hospitality Box 3 (₹6,000), seen earlier, had sold out. Upper-level box numbers on District's map start at the high-bearing end of each stand.

F Stand also has two lower boxes and a Media area behind the front blocks of F Lower. From the G side the map reads Media, Box 1, Box 2; Box 2 shows as sold out. The app builds all three (`LOWER_BOXES` in `src/v2/seats.ts`), but their size, height and seat count are estimates.

## Representational images

District shows an image for the 17 seated sections and the six I and J boxes, and none for the F and H boxes or the lawn. G Upper and H Upper share one image. The images are District's own and are labelled "Representational view", so they are a rough guide only and are not part of this repository.

## Map labels seen on the District map
G Level 1, F Hospitality Lower Box (1, 2) and Media, G Hospitality Box (1-6), MCC Lower, KMK (Lower), H Lower Lawn, a small box beside the lawn.
