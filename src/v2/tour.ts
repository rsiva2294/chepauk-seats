/**
 * The scripted drone fly-through (`?tour`), for screen recording. Edit SHOTS to change it: everything
 * here is data and arithmetic, with no three.js or React.
 */
import { polarToWorld } from '../engine/stadiumLayout';
import type { Stadium, V2Seat } from './seats';

/** A place as bearing (degrees clockwise from north), distance from the pitch centre and height, in metres. */
export type Polar = [bearing: number, radius: number, height: number];

export interface Pose {
  at: Polar;
  look: Polar;
  fov: number;
}

/** A seat picked by how far back its row is and how far along the row, both 0 to 1. */
export interface SeatSpot {
  section: string;
  row: number;
  along: number;
}

/** `'seat'` stands for the eye of the shot's seat, so a flight can end, or start, exactly in it. */
export type Keyframe = Pose | { at: 'seat'; look: Polar; fov: number };

export interface Shot {
  seconds: number;
  /** Hour of the day in Chennai, which sets the sun and sky. 19.5 is under floodlights. */
  hour: number;
  /** What the seats are coloured by. `real` also makes the roofs solid. */
  colors: 'real' | 'score' | 'sun';
  /** Detailed chairs and spectators are drawn around this seat. */
  seat?: SeatSpot;
  from: Keyframe;
  to: Keyframe;
  title?: string;
  subtitle?: string;
  /** Fade through black into this shot. Leave out to carry straight on from the one before. */
  fade?: boolean;
}

const PITCH: Polar = [0, 0, 1];
const DIVE_SEAT: SeatSpot = { section: 'E-upper', row: 0.35, along: 0.5 };
const LOW_SEAT: SeatSpot = { section: 'J-lower', row: 0.55, along: 0.5 };

export const SHOTS: Shot[] = [
  {
    seconds: 8,
    hour: 18.5,
    colors: 'real',
    fade: true,
    from: { at: [150, 430, 190], look: [0, 0, 10], fov: 34 },
    to: { at: [205, 250, 120], look: [0, 0, 8], fov: 38 },
    title: 'Chepauk',
    subtitle: 'Every seat, before you book',
  },
  {
    seconds: 7,
    hour: 19.5,
    colors: 'real',
    fade: true,
    from: { at: [250, 52, 26], look: [70, 80, 14], fov: 62 },
    to: { at: [330, 48, 34], look: [150, 80, 16], fov: 62 },
    subtitle: 'M. A. Chidambaram Stadium, rebuilt in 3D',
  },
  {
    seconds: 6,
    hour: 19.5,
    colors: 'score',
    fade: true,
    from: { at: [165, 150, 310], look: PITCH, fov: 40 },
    to: { at: [195, 125, 290], look: PITCH, fov: 40 },
    title: 'Which seats see it best?',
    subtitle: 'Gold is best, then green. Red seats compromise.',
  },
  {
    seconds: 6,
    hour: 15.5,
    colors: 'sun',
    from: { at: [195, 125, 290], look: PITCH, fov: 40 },
    to: { at: [230, 140, 300], look: PITCH, fov: 40 },
    title: 'Sun or shade?',
    subtitle: '3:30 PM start: orange is in the sun, blue is shaded',
  },
  {
    seconds: 7,
    hour: 19.5,
    colors: 'real',
    fade: true,
    seat: DIVE_SEAT,
    from: { at: [255, 30, 75], look: [90, 70, 8], fov: 55 },
    to: { at: 'seat', look: PITCH, fov: 62 },
    title: 'Pick a seat',
  },
  {
    seconds: 6,
    hour: 19.5,
    colors: 'real',
    seat: DIVE_SEAT,
    from: { at: 'seat', look: PITCH, fov: 62 },
    to: { at: 'seat', look: [350, 45, 6], fov: 58 },
    title: 'This is your view',
  },
  {
    seconds: 6,
    hour: 19.5,
    colors: 'real',
    fade: true,
    seat: LOW_SEAT,
    from: { at: 'seat', look: [200, 30, 3], fov: 64 },
    to: { at: 'seat', look: [340, 30, 3], fov: 58 },
    subtitle: 'Down by the boundary, or up under the roof',
  },
  {
    seconds: 9,
    hour: 19.5,
    colors: 'real',
    fade: true,
    from: { at: [20, 60, 45], look: [200, 60, 15], fov: 58 },
    to: { at: [330, 340, 175], look: [0, 0, 10], fov: 36 },
    title: 'Chepauk Seat Finder',
    subtitle: 'A fan-made 3D model. Views are estimates.',
  },
];

export const TOUR_SECONDS = SHOTS.reduce((sum, shot) => sum + shot.seconds, 0);

/** Half the length of a fade through black, in seconds. */
const FADE = 0.6;

export function seatFor(stadium: Stadium, spot: SeatSpot): V2Seat {
  const rows = stadium.rowsBySection.get(spot.section)!;
  const row = rows[Math.round(spot.row * (rows.length - 1))];
  return row[Math.round(spot.along * (row.length - 1))];
}

/** Which shot is playing at `time`, how far through it, and how black the screen is (0 to 1). */
export function shotAt(time: number, shots: Shot[] = SHOTS) {
  let start = 0;
  let index = 0;
  while (index < shots.length - 1 && time >= start + shots[index].seconds) start += shots[index++].seconds;
  const shot = shots[index];
  const local = Math.min(Math.max(time - start, 0), shot.seconds);
  const fadeIn = shot.fade ? 1 - local / FADE : 0;
  const next = shots[index + 1];
  const fadeOut = !next || next.fade ? 1 - (shot.seconds - local) / FADE : 0;
  return { index, shot, local, progress: local / shot.seconds, black: Math.max(0, Math.min(1, fadeIn, 1), fadeOut) };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPolar = (a: Polar, b: Polar, t: number): Polar => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

function resolve(stadium: Stadium, shot: Shot, key: Keyframe, other: Keyframe): Pose {
  if (key.at !== 'seat') return key;
  const seat = seatFor(stadium, shot.seat!);
  // Take the bearing nearest the other end of the move, so the camera never goes the long way round.
  const near = other.at === 'seat' ? seat.angleDeg : other.at[0];
  const bearing = seat.angleDeg + 360 * Math.round((near - seat.angleDeg) / 360);
  return { ...key, at: [bearing, seat.radiusM, seat.eyeY + 0.05] };
}

/** World-space camera position, look-at point and field of view part way through a shot. */
export function cameraAt(stadium: Stadium, shot: Shot, progress: number) {
  const from = resolve(stadium, shot, shot.from, shot.to);
  const to = resolve(stadium, shot, shot.to, shot.from);
  // Ease only partly, so the camera never quite stops between shots that run on.
  const t = lerp(progress, progress * progress * (3 - 2 * progress), 0.7);
  const world = ([bearing, radius, height]: Polar) => polarToWorld(radius, bearing, height);
  return {
    position: world(lerpPolar(from.at, to.at, t)),
    target: world(lerpPolar(from.look, to.look, t)),
    fov: lerp(from.fov, to.fov, t),
  };
}

/** Shots are framed for a wide screen. On a narrow or upright one, widen the view to keep the sides in. */
export function fitFov(fov: number, aspect: number): number {
  const stretch = Math.max(1, 1.5 / aspect);
  return Math.min(100, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * stretch) * 180) / Math.PI);
}
