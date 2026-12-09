import { STAND_DEFINITIONS, STAND_ORDER } from '../data/chepaukData';
import { computeSeatCValueMm, polarToWorld, rowIndexToLabel } from '../engine/stadiumLayout';
import type { SeatRecord, StandId, TierKind, TierSpec } from '../types/stadium';
import type { MatchConfig } from './match';
import { MATCHES } from './matches';
import { SEAT_PLAN, parseRow, planAisles, type SectionPlan } from './seatPlan';

/**
 * Venue layout: the numbered sections and their seats come from seatPlan.ts (see
 * docs/district-seat-data.md). This is the same for every match.
 * What a match changes (prices, which sections are on sale) lives in a MatchConfig.
 * There is no availability or live inventory in the app.
 */
export type SaleMode = 'seated' | 'free' | 'off';

export interface Section {
  id: string; // e.g. "C-lower"
  label: string; // "C Lower"
  standId: StandId;
  tier: TierKind;
  sale: SaleMode;
  price: number | null;
  rows: number;
  seats: number; // target seat count
  blocks: number;
  photo?: string;
  note?: string;
  /** What one box is called, for sections divided into numbered boxes. */
  boxName?: string;
}

/**
 * F Stand's lower hospitality boxes and the Media room, behind the front blocks of F Lower. District's
 * map places them in this order from the G side: Media, Box 1, Box 2. Size and height are estimates.
 */
export const LOWER_BOXES: { id: string; mediaStartDeg: number; startDeg: number; endDeg: number; spec: TierSpec } = {
  id: 'F-lowerbox',
  mediaStartDeg: 22.5,
  startDeg: 28.8,
  endDeg: 42.7,
  spec: {
    tierKind: 'box',
    label: 'F Lower Box 1–2',
    rows: 3,
    seatsPerRow: 24,
    startRadiusM: 89.5,
    rowDepthM: 0.95,
    startHeightM: 4.6,
    rowRiseM: 0.35,
    gates: ['8'],
    hasRoofOverhang: true,
    boxCount: 2,
  },
};

/** H's lower tier is two portions on District's map: the lawn on the front rows and seating behind it. */
const H_LAWN_ROWS = 12;

/**
 * Smaller portions District's map draws apart from the main tiers. None was on sale when checked, and
 * their sizes and heights are estimates. `floor: false` means a main tier's floor already carries them.
 */
export const EXTRA_PORTIONS: {
  id: string;
  standId: 'H' | 'I' | 'G';
  label: string;
  startDeg: number;
  endDeg: number;
  floor: boolean;
  spec: TierSpec;
}[] = (
  [
    ['H-lowerrear', 'H', 'H Lower', 318.3, 344, false, 12, 38, 87.7, 0.85, 4.2, 0.2],
    ['I-lowerda', 'I', 'I Lower Accessible', 288, 312, true, 2, 30, 74.4, 1.2, 1.0, 0.15],
    ['G-level1', 'G', 'G Level 1', 346, 354, true, 4, 14, 89, 0.9, 5.4, 0.35],
  ] as const
).map(
  ([
    id,
    standId,
    label,
    startDeg,
    endDeg,
    floor,
    rows,
    seatsPerRow,
    startRadiusM,
    rowDepthM,
    startHeightM,
    rowRiseM,
  ]) => ({
    id,
    standId,
    label,
    startDeg,
    endDeg,
    floor,
    spec: {
      tierKind: 'lower',
      label,
      rows,
      seatsPerRow,
      startRadiusM,
      rowDepthM,
      startHeightM,
      rowRiseM,
      gates: [],
      hasRoofOverhang: false,
    },
  }),
);

/** Sections with a seat plan, and whether there is a local photo for them. */
const NUMBERED: Record<string, { photo: boolean }> = Object.fromEntries(
  Object.keys(SEAT_PLAN).map((id) => [id, { photo: !['F-upper', 'G-upper', 'H-upper', 'KMK-lower'].includes(id) }]),
);

interface PlannedSeat {
  /** Position along the stand as a bearing, before wrapping to 0–360. */
  angle: number;
  block: number;
  number: number;
  /** Width of one seat along the arc, in degrees. */
  pitchDeg: number;
}

/** Seats of one planned row, in increasing bearing. Numbering starts at 1 on the spectator's left. */
function plannedRow(plan: SectionPlan, row: string, startDeg: number, spanDeg: number): PlannedSeat[] {
  const runs = parseRow(row);
  const total = runs.reduce((sum, run) => sum + run.count, 0);
  const pitchDeg = spanDeg / (plan.width + 1);
  const seats: PlannedSeat[] = [];
  for (const [block, { start, count }] of runs.entries()) {
    for (let j = 0; j < count; j++) {
      const angle = startDeg + (start + j + 0.5) * pitchDeg;
      seats.push({ angle, block, number: total - seats.length, pitchDeg });
    }
  }
  return seats;
}

/** Evenly filled blocks, for the sections without numbered seating. */
function evenRow(seatsPerRow: number, blocks: number, startDeg: number, spanDeg: number): PlannedSeat[] {
  const gap = blocks >= 8 ? 0.7 : blocks >= 4 ? 1.3 : 1.6;
  const blockSpan = (spanDeg - (blocks - 1) * gap) / blocks;
  const baseInBlock = Math.floor(seatsPerRow / blocks);
  const extra = seatsPerRow - baseInBlock * blocks;
  const seats: PlannedSeat[] = [];
  for (let block = 0; block < blocks; block++) {
    const inBlock = baseInBlock + (block < extra ? 1 : 0);
    const pitchDeg = blockSpan / inBlock;
    for (let j = 0; j < inBlock; j++) {
      const angle = startDeg + block * (blockSpan + gap) + (j + 0.5) * pitchDeg;
      seats.push({ angle, block, number: seats.length + 1, pitchDeg });
    }
  }
  return seats;
}

const TIER_NAME: Record<TierKind, string> = { lower: 'Lower', box: 'Hospitality', upper: 'Upper' };

export interface V2Seat extends SeatRecord {
  sectionId: string;
  /** Which unbroken run of seats in its row this is in. Seats sold together share it. */
  blockIndex: number;
  onSale: boolean;
  /** Decorative only: whether the crowd renderer puts a spectator here. Not a booking state. */
  occupied: boolean;
  price: number | null;
  angleUnwrapped: number;
  /** Half-width of the seat footprint along the arc (m) for rendering. */
  seatWidthM: number;
}

export interface TierGeom {
  r0: number;
  depth: number;
  h0: number;
  rise: number;
  rows: number;
  startDeg: number;
  endDeg: number;
}

export interface Stadium {
  match: MatchConfig;
  seats: V2Seat[];
  sections: Section[];
  sectionById: Map<string, Section>;
  rowsBySection: Map<string, V2Seat[][]>;
  geom: Map<string, TierGeom>;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildSections(match: MatchConfig): Section[] {
  const sections: Section[] = [];
  for (const standId of STAND_ORDER) {
    const stand = STAND_DEFINITIONS[standId];
    for (const tier of ['lower', 'box', 'upper'] as TierKind[]) {
      const spec = stand.tiers[tier];
      const id = `${standId}-${tier}`;
      const plan = SEAT_PLAN[id];
      if (tier === 'box' && LOWER_BOXES.id.startsWith(`${standId}-`)) {
        const priced = match.boxPrices?.[LOWER_BOXES.id];
        sections.push({
          id: LOWER_BOXES.id,
          label: `${standId} Lower Hospitality Boxes`,
          standId,
          tier,
          sale: priced ? 'free' : 'off',
          price: priced ? Math.min(...Object.values(priced)) : null,
          rows: LOWER_BOXES.spec.rows,
          seats: LOWER_BOXES.spec.rows * LOWER_BOXES.spec.seatsPerRow,
          blocks: LOWER_BOXES.spec.boxCount!,
          boxName: 'Lower Box',
          note: priced
            ? 'Free seating inside the box. Only the boxes priced for this match are on sale.'
            : 'Not on sale for this match.',
        });
      }
      if (plan) {
        const runs = plan.rows.flatMap(parseRow);
        const price = match.prices[id] ?? null;
        sections.push({
          id,
          label: id === 'KMK-upper' ? 'KMK Terrace' : `${standId} ${TIER_NAME[tier]}`,
          standId,
          tier,
          sale: price === null ? 'off' : 'seated',
          price,
          rows: plan.rows.length,
          seats: runs.reduce((sum, run) => sum + run.count, 0),
          blocks: planAisles(plan).length + 1,
          photo: NUMBERED[id].photo
            ? `/photos/${standId.toLowerCase()}-${tier}.jpg`.replace('kmk-upper', 'kmk-terrace')
            : undefined,
        });
        continue;
      }
      if (tier === 'box') {
        const priced = match.boxPrices?.[id];
        sections.push({
          id,
          label: `${standId} Hospitality Boxes`,
          standId,
          tier,
          sale: priced ? 'free' : 'off',
          price: priced ? Math.min(...Object.values(priced)) : null,
          rows: spec.rows,
          seats: spec.rows * spec.seatsPerRow,
          blocks: spec.boxCount ?? 1,
          boxName: 'Hospitality Box',
          note: priced
            ? 'Free seating inside the box. Only the boxes priced for this match are on sale.'
            : 'Not on sale for this match.',
        });
        continue;
      }
      const isLawn = standId === 'H' && tier === 'lower';
      const lawnPrice = isLawn ? (match.prices[id] ?? null) : null;
      sections.push({
        id,
        label: isLawn ? 'H Lower Lawn' : id === 'MCC-upper' ? 'MCC Terrace' : `${standId} ${TIER_NAME[tier]}`,
        standId,
        tier,
        sale: lawnPrice !== null ? 'free' : 'off',
        price: lawnPrice,
        rows: isLawn ? H_LAWN_ROWS : spec.rows,
        seats: (isLawn ? H_LAWN_ROWS : spec.rows) * spec.seatsPerRow,
        blocks: 3,
        note: lawnPrice !== null ? 'Hospitality lawn, free seating.' : 'Not on sale for this match.',
      });
    }
  }
  for (const part of EXTRA_PORTIONS) {
    sections.push({
      id: part.id,
      label: part.label,
      standId: part.standId,
      tier: 'lower',
      sale: 'off',
      price: null,
      rows: part.spec.rows,
      seats: part.spec.rows * part.spec.seatsPerRow,
      blocks: part.id === 'H-lowerrear' ? 3 : 1,
      note: 'Sold out on District when last checked.',
    });
  }
  return sections;
}

export function usableSectionArc(
  sectionId: string,
  startDeg: number,
  endDeg: number,
): { usableStart: number; usableEnd: number; usableSpan: number } {
  if (sectionId === LOWER_BOXES.id) {
    return { usableStart: startDeg + 0.5, usableEnd: endDeg - 0.5, usableSpan: endDeg - startDeg - 1.0 };
  }
  const [standId, tier] = sectionId.split('-');
  if (tier === 'lower' && ['F', 'E', 'D', 'C', 'K', 'J', 'I'].includes(standId)) {
    const startInset = ['E', 'D', 'C', 'J', 'I'].includes(standId) ? 0.15 : 0.65;
    const endInset = ['F', 'E', 'D', 'K', 'J'].includes(standId) ? 0.15 : 0.65;
    const usableStart = startDeg + startInset;
    const usableEnd = endDeg - endInset;
    return { usableStart, usableEnd, usableSpan: usableEnd - usableStart };
  }
  const inset = 1.1;
  const usableStart = startDeg + inset;
  const usableEnd = endDeg - inset;
  return { usableStart, usableEnd, usableSpan: usableEnd - usableStart };
}

export function buildStadium(match: MatchConfig = MATCHES[0]): Stadium {
  const sections = buildSections(match);
  const sectionById = new Map(sections.map((s) => [s.id, s]));
  const seats: V2Seat[] = [];
  const rowsBySection = new Map<string, V2Seat[][]>();
  const geom = new Map<string, TierGeom>();
  let index = 0;

  for (const section of sections) {
    const stand = STAND_DEFINITIONS[section.standId];
    const lowerBox = section.id === LOWER_BOXES.id ? LOWER_BOXES : null;
    const part = EXTRA_PORTIONS.find((p) => p.id === section.id);
    const spec = part?.spec ?? (lowerBox ? lowerBox.spec : stand.tiers[section.tier]);
    const rows = section.rows;
    // The lawn covers only the front of H's lower floor, which keeps its full depth
    const gridRows = section.id === 'H-lower' ? spec.rows : rows;
    const totalDepth = spec.rows * spec.rowDepthM;
    const totalRise = spec.rows * spec.rowRiseM;
    const depth = totalDepth / gridRows;
    const rise = totalRise / gridRows;
    const startDeg = part?.startDeg ?? lowerBox?.startDeg ?? spec.startDeg ?? stand.startDeg;
    const endDeg = part?.endDeg ?? lowerBox?.endDeg ?? spec.endDeg ?? stand.endDeg;
    const { usableStart, usableSpan } = usableSectionArc(section.id, startDeg, endDeg);

    geom.set(section.id, {
      r0: spec.startRadiusM,
      depth,
      h0: spec.startHeightM,
      rise,
      rows: gridRows,
      startDeg,
      endDeg,
    });

    const plan = SEAT_PLAN[section.id];

    const rowArrays: V2Seat[][] = [];
    for (let r = 0; r < rows; r++) {
      const frontRows = plan?.frontRows ?? [];
      const rowLabel = frontRows[r] ?? rowIndexToLabel(r - frontRows.length);
      const radiusM = spec.startRadiusM + r * depth;
      const y = spec.startHeightM + r * rise;
      const eyeY = y + 1.12;
      const cValueMm = computeSeatCValueMm(radiusM, eyeY, spec.rowRiseM, spec.rowDepthM);
      const isHospitalityLawn = section.id === 'H-lower';
      const row: V2Seat[] = [];
      const planned = plan
        ? plannedRow(plan, plan.rows[r], usableStart, usableSpan)
        : evenRow(spec.seatsPerRow, Math.max(1, section.blocks), usableStart, usableSpan);
      let skipped = 0;

      for (const [j, { angle: raw, block: b, number, pitchDeg }] of planned.entries()) {
        const angleDeg = ((raw % 360) + 360) % 360;

        // Unplanned sections leave the sightscreen wedge empty and number around it.
        if (!plan && spec.splitSightscreenGapDeg) {
          const centerDist = Math.abs(((angleDeg + 180) % 360) - 180);
          if (centerDist < spec.splitSightscreenGapDeg / 2) {
            skipped++;
            continue;
          }
        }
        const seatNumber = number - skipped;

        const pos = polarToWorld(radiusM, angleDeg, y);
        let boxNumber: number | undefined;
        if (section.tier === 'box' && spec.boxCount) {
          // As on District's map: upper-level Box 1 is at the high-bearing end of the stand, but the
          // lower boxes count the other way, from beside the Media room.
          boxNumber = lowerBox ? b + 1 : Math.max(1, spec.boxCount - b);
        }

        let price: number | null = section.price;
        let onSale = section.sale !== 'off';
        if (section.tier === 'box') {
          price = boxNumber ? (match.boxPrices?.[section.id]?.[boxNumber] ?? null) : null;
          onSale = price !== null;
        }

        const normCenteredNorth = Math.abs(((angleDeg + 180) % 360) - 180);
        const isMediaOrCameraZone =
          section.standId === 'G' && section.tier === 'upper' && r <= 7 && normCenteredNorth <= 3.5;
        const isWheelchairZone = section.standId === 'I' && section.tier === 'lower' && r <= 3 && b === 0 && j < 12;

        const arcPerSeat = (pitchDeg * Math.PI * radiusM) / 180;
        const seat: V2Seat = {
          index,
          id: `${section.id}-${rowLabel}-${seatNumber}`,
          standId: section.standId,
          tierKind: section.tier,
          tierLabel: section.label,
          rowIndex: r,
          rowLabel,
          seatNumber,
          boxNumber,
          angleDeg,
          radiusM,
          x: pos.x,
          y: pos.y,
          z: pos.z,
          eyeY,
          cValueMm,
          isWheelchairZone,
          isMediaOrCameraZone,
          isHospitalityLawn,
          sectionId: section.id,
          blockIndex: b,
          onSale,
          occupied: onSale && hashString(`${section.id}-${rowLabel}-${seatNumber}`) % 100 < 62,
          price,
          angleUnwrapped: raw,
          seatWidthM: Math.min(0.62, Math.max(0.26, arcPerSeat * 0.78)),
        };
        seats.push(seat);
        row.push(seat);
        index++;
      }
      row.sort((a, b) => a.angleUnwrapped - b.angleUnwrapped);
      rowArrays.push(row);
    }
    rowsBySection.set(section.id, rowArrays);
  }

  return { match, seats, sections, sectionById, rowsBySection, geom };
}
