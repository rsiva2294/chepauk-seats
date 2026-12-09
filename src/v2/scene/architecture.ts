import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STAND_DEFINITIONS, STAND_ORDER } from '../../data/chepaukData';
import { polarToWorld } from '../../engine/stadiumLayout';
import { EXTRA_PORTIONS, LOWER_BOXES, usableSectionArc, type Stadium, type TierGeom } from '../seats';
import { cylinderArc, DEG, sectorSurface } from './geometry';
import { SEAT_PLAN, planAisles } from '../seatPlan';
import { matchBannerTexture } from './textures';

const BOUNDARY_RADIUS_M = 70;

/** Prepares a geometry for attribute-consistent merging (position + normal only). */
function prep(geo: THREE.BufferGeometry, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (g.hasAttribute('uv')) g.deleteAttribute('uv');
  if (matrix) g.applyMatrix4(matrix);
  if (!g.hasAttribute('normal')) g.computeVertexNormals();
  return g;
}

function mergeBucket(bucket: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(bucket, false);
  for (const g of bucket) g.dispose();
  if (!merged) throw new Error('Failed to merge stadium geometry bucket');
  return merged;
}

function tentRoof(
  startDeg: number,
  endDeg: number,
  rIn: number,
  rOut: number,
  h: number,
  tents: number,
  { dip, lift, swell, ends }: { dip: number; lift: number; swell: number; ends?: boolean } = {
    dip: 5,
    lift: 1.5,
    swell: 5.5,
  },
): THREE.BufferGeometry {
  const seg = tents * 10;
  const rows = 6;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const f = i / seg;
    const a = (startDeg + (endDeg - startDeg) * f) * DEG;
    // With `ends`, crests sit at 0.18–0.82 of the stand and the two outer ones (over the masts) stand tallest
    const phase = ends ? (f - 0.18) / (0.64 / (tents - 1)) : f * tents - 0.5;
    const wave = 0.5 + 0.5 * Math.cos(phase * Math.PI * 2);
    const peak = ends && phase > 0.5 && phase < tents - 1.5 ? wave * 0.5 : wave;
    const sa = Math.sin(a);
    const ca = -Math.cos(a);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const r = rIn + (rOut - rIn) * t - (1 - peak) * dip * t * t;
      const y =
        h -
        4 +
        t * 4 +
        peak * (lift + swell * t) * Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.5) -
        (1 - peak) * 1.4 * t;
      pos.push(r * sa, y, r * ca);
    }
  }
  const w = rows + 1;
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < rows; j++) {
      const a = i * w + j;
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function pushTube(
  bucket: THREE.BufferGeometry[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  radialSegments = 5,
) {
  const dv = new THREE.Vector3().subVectors(b, a);
  const len = dv.length();
  if (len < 1e-4) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegments);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dv.normalize());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  bucket.push(prep(geo, mat));
  geo.dispose();
}

function pushBox(
  bucket: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
    new THREE.Vector3(1, 1, 1),
  );
  bucket.push(prep(geo, mat));
  geo.dispose();
}

function aisleAnglesDeg(startDeg: number, endDeg: number, sectionId: string, blocks: number): number[] {
  const { usableStart, usableSpan } = usableSectionArc(sectionId, startDeg, endDeg);
  const plan = SEAT_PLAN[sectionId];
  if (plan) return planAisles(plan).map((col) => usableStart + ((col + 0.5) / (plan.width + 1)) * usableSpan);
  const gap = blocks >= 8 ? 0.7 : blocks >= 4 ? 1.3 : 1.6;
  const blockSpan = (usableSpan - (blocks - 1) * gap) / blocks;
  const out: number[] = [];
  for (let b = 0; b < blocks - 1; b++) {
    out.push(usableStart + (b + 1) * blockSpan + (b + 0.5) * gap);
  }
  return out;
}

/** KMK's ground floor under the lower tier: white piers, dark doors and windows, and a slab edge above. */
function buildKmkGroundFloor(
  scene: THREE.Scene,
  geos: THREE.BufferGeometry[],
  startDeg: number,
  endDeg: number,
  r: number,
  height: number,
) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#eceae4';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#26303a';
  g.fillRect(20, 52, 100, 204);
  g.fillRect(150, 70, 90, 120);
  g.fillStyle = '#9aa0a6';
  g.fillRect(68, 52, 5, 204);
  g.fillRect(193, 70, 4, 120);
  g.fillStyle = '#b9b6ae';
  g.fillRect(0, 34, 256, 8);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.set(10, 1);
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, height, 54, 1, true, Math.PI - endDeg * DEG, (endDeg - startDeg) * DEG),
    new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0x333333, side: THREE.DoubleSide }),
  );
  wall.position.y = height / 2;
  wall.receiveShadow = true;
  scene.add(wall);
  geos.push(wall.geometry);
}

/** Solid white end walls with small windows, following the rake of KMK's tiers. */
function buildKmkEnds(scene: THREE.Scene, geos: THREE.BufferGeometry[], startDeg: number, endDeg: number) {
  // outline in (radius, height)
  const outline = [
    [78.4, 0],
    [115.5, 0],
    [115.5, 30],
    [99.2, 18],
    [94.2, 15],
    [94.2, 11.4],
    [78.4, 5.2],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xeeece6, emissive: 0x333330, side: THREE.DoubleSide });
  const winMat = new THREE.MeshLambertMaterial({ color: 0x232c36 });
  for (const [deg, inward] of [
    [startDeg + 0.35, 1],
    [endDeg - 0.35, -1],
  ]) {
    const geo = new THREE.ShapeGeometry(new THREE.Shape(outline));
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const p = polarToWorld(pos.getX(i), deg, pos.getY(i));
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    geo.computeVertexNormals();
    scene.add(new THREE.Mesh(geo, wallMat));
    geos.push(geo);

    // a narrow white stair block, so each end also reads from across the ground
    const pierDeg = deg + inward * 0.2;
    const pier = new THREE.BoxGeometry(1.9, 18, 4);
    const at = polarToWorld(96, pierDeg, 9);
    const block = new THREE.Mesh(pier, wallMat);
    block.position.set(at.x, at.y, at.z);
    block.rotation.y = -pierDeg * DEG;
    scene.add(block);
    geos.push(pier);
    for (const y of [2.4, 6.4, 10.4, 14.4]) {
      const win = new THREE.BoxGeometry(0.9, 1.5, 0.12);
      const p = polarToWorld(93.95, pierDeg, y);
      const m = new THREE.Mesh(win, winMat);
      m.position.set(p.x, p.y, p.z);
      m.rotation.y = -pierDeg * DEG;
      scene.add(m);
      geos.push(win);
    }
    for (const y of [2.4, 6.4, 10.4, 14.4]) {
      for (const r of [98, 103, 108]) {
        const win = new THREE.BoxGeometry(0.12, 1.5, 2);
        const p = polarToWorld(r, deg + inward * 0.06, y);
        const m = new THREE.Mesh(win, winMat);
        m.position.set(p.x, p.y, p.z);
        m.rotation.y = -deg * DEG;
        scene.add(m);
        geos.push(win);
      }
    }
  }
}

/** Degrees of G Stand's lower tier left open for the sightscreen bay. */
const G_BAY = [353, 367] as const;

/** Molded L-shaped chair (pan + tilted backrest) and dark steel pedestal post for Seat-View LOD. */
export function createLChairGeometries(): { seatGeo: THREE.BufferGeometry; legGeo: THREE.BufferGeometry } {
  const pan = new THREE.BoxGeometry(1, 0.055, 0.38);
  pan.translate(0, 0.38, 0.05);

  const back = new THREE.BoxGeometry(1, 0.44, 0.05);
  back.rotateX(-0.18);
  back.translate(0, 0.58, -0.15);

  const seatGeo = mergeGeometries([pan, back], false)!;
  pan.dispose();
  back.dispose();

  const post = new THREE.BoxGeometry(0.065, 0.36, 0.065);
  post.translate(0, 0.18, -0.02);
  const foot = new THREE.BoxGeometry(0.14, 0.025, 0.14);
  foot.translate(0, 0.0125, -0.02);
  const legGeo = mergeGeometries([post, foot], false)!;
  post.dispose();
  foot.dispose();

  return { seatGeo, legGeo };
}

export interface StadiumArchitecture {
  setAtmosphere: (night: boolean) => void;
  dispose: () => void;
}

/**
 * Builds the architectural shell across all 11 Chepauk stands using merged static
 * material buckets (~12 draw calls total instead of thousands of per-element meshes):
 * - Warm concrete risers, lower walkway & stepped aisle stairs (green turf on H Lower Lawn)
 * - 360° 3D steel picket fence casting striped shadows across the concrete perimeter walkway
 * - Cantilevered concrete hospitality soffits, radial beams, transfer columns, reflective glass (C–K) & open balconies (KMK/MCC)
 * - Silver tubular aisle handrails & upper-deck front railings
 * - PTFE scalloped canopies with curved steel arch trusses, outrigger struts & tapered masts
 */
export function buildStadiumArchitecture(
  scene: THREE.Scene,
  roofsGroup: THREE.Group,
  slabs: THREE.Mesh[],
  stadium: Stadium,
): StadiumArchitecture {
  // Shared lit architectural materials
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xd9d4ca,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xc6c0b6,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const stepMat = new THREE.MeshStandardMaterial({
    color: 0xb0aba2,
    roughness: 0.88,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const soffitWarmMat = new THREE.MeshStandardMaterial({
    color: 0xd8cdb8,
    roughness: 0.85,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const fasciaMat = new THREE.MeshStandardMaterial({
    color: 0xe6e2d8,
    roughness: 0.65,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e232b,
    roughness: 0.45,
    metalness: 0.65,
    side: THREE.DoubleSide,
  });
  const silverRailMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.3, metalness: 0.72 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2634,
    transparent: true,
    opacity: 0.42,
    roughness: 0.06,
    metalness: 0.18,
    envMapIntensity: 1.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const windowMat = (color: number, opacity: number) =>
    new THREE.MeshStandardMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      roughness: 0.18,
      metalness: 0.35,
      side: THREE.DoubleSide,
    });
  const suiteWindowMat = windowMat(0x4a6670, 0.88); // G's glazed suites
  const loungeWindowMat = windowMat(0x2f5a55, 0.92); // behind F's lower boxes
  const mediaWindowMat = windowMat(0x9fc4b4, 1); // F's Media room front, pale green
  const mediaShelfMat = new THREE.MeshStandardMaterial({ color: 0xc9dfd0, roughness: 0.6 });
  const trussMat = new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.35, metalness: 0.55 });
  const roofTopMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1ea,
    roughness: 0.55,
    metalness: 0.04,
    side: THREE.FrontSide,
  });
  const roofUnderMat = new THREE.MeshStandardMaterial({
    color: 0xe6decb,
    roughness: 0.72,
    metalness: 0.02,
    side: THREE.BackSide,
  });
  const cableMat = new THREE.LineBasicMaterial({ color: 0xb4bcc8 });
  const mccLawnMat = new THREE.MeshStandardMaterial({
    color: 0x4e8c38,
    roughness: 0.92,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  const whiteFenceMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.6,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  // Configurable per-match fascia banner materials (rendered on KMK, MCC & C–K hospitality noses)
  const banners = stadium.match.banners;
  const bannerMaterials: THREE.MeshBasicMaterial[] = [];
  const makeBannerMat = (variant: 'stand' | 'kmk' | 'lower') => {
    const tex = matchBannerTexture(banners!, variant);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide });
    bannerMaterials.push(mat);
    return mat;
  };
  const standBannerMat = banners ? makeBannerMat('stand') : null;
  const kmkBannerMat = banners ? makeBannerMat('kmk') : null;
  const lowerBannerMat = banners ? makeBannerMat('lower') : null;

  // Buckets for static merging across all 11 stands
  const geos: THREE.BufferGeometry[] = [];
  const bConcrete: THREE.BufferGeometry[] = [];
  const bWhiteFence: THREE.BufferGeometry[] = [];
  const bDeck: THREE.BufferGeometry[] = [];
  const bSteps: THREE.BufferGeometry[] = [];
  const bSoffit: THREE.BufferGeometry[] = [];
  const bFascia: THREE.BufferGeometry[] = [];
  const bDark: THREE.BufferGeometry[] = [];
  const bSilver: THREE.BufferGeometry[] = [];
  const bGlass: THREE.BufferGeometry[] = [];
  const bRoofTop: THREE.BufferGeometry[] = [];
  const bRoofUnder: THREE.BufferGeometry[] = [];
  const bTruss: THREE.BufferGeometry[] = [];
  const cablePts: number[] = [];

  // 1. 360° pale concrete perimeter walkway, boundary curb & 3D steel picket fence
  {
    const wk = sectorSurface(0, 360, 73.4, 0.05, 78.2, 0.05, 144);
    bDeck.push(prep(wk));
    wk.dispose();

    const cb = cylinderArc(73.4, 0.16, 0.08, 0, 360, 144);
    bConcrete.push(prep(cb));
    cb.dispose();

    // Perimeter steel picket fence around C–H and I–K stands, with breaks at the inter-stand tunnel mouths
    for (const [fenceFrom, fenceTo] of [
      [-135, -106.5],
      [-103.5, -76.5],
      [-73.5, -45],
      [-43.5, -14],
      [-14, 15],
      [15, 43.5],
      [46.5, 73.5],
      [76.5, 103.5],
      [106.5, 135],
    ]) {
      const pickets = Math.max(8, Math.round((760 * (fenceTo - fenceFrom)) / 360));
      for (let i = 0; i <= pickets; i++) {
        const deg = fenceFrom + ((fenceTo - fenceFrom) * i) / pickets;
        const p = polarToWorld(73.42, deg, 0.82);
        pushBox(bDark, 0.032, 1.56, 0.032, p.x, p.y, p.z, -deg * DEG);
      }
      for (const ry of [0.78, 1.55]) {
        const rl = cylinderArc(
          73.42,
          0.035,
          ry,
          fenceFrom,
          fenceTo,
          Math.max(8, Math.round((fenceTo - fenceFrom) * 0.8)),
        );
        bDark.push(prep(rl));
        rl.dispose();
      }
    }

    // Walkway bridges linking neighbouring upper stands across the wind gaps, at hospitality level
    for (const gapDeg of [45, 75, 105, 255, 285]) {
      const p = polarToWorld(96.5, gapDeg, 10.5);
      const w = 96.5 * 4.6 * DEG;
      pushBox(bDark, w, 0.55, 1.6, p.x, p.y, p.z, -gapDeg * DEG);
      pushBox(bFascia, w, 0.12, 1.8, p.x, p.y + 0.34, p.z, -gapDeg * DEG);
    }

    // Concourse tunnel mouths below the K–J and J–I wind gaps, where District's map leaves the lower tier empty
    for (const tDeg of [255, 285]) {
      const mouth = polarToWorld(83.5, tDeg, 2.4);
      pushBox(bDark, 4.2, 3, 8.8, mouth.x, mouth.y, mouth.z, -tDeg * DEG);
      for (const side of [-1.25, 1.25]) {
        const cp = polarToWorld(82.0, tDeg + side, 2.4);
        pushBox(bConcrete, 0.5, 3.2, 10.5, cp.x, cp.y, cp.z, -(tDeg + side) * DEG);
      }
    }

    // Home & Away player dugouts on the South apron flanking the KMK sightscreen (matches BBL / KMK footage)
    for (const dugDeg of [153, 166]) {
      const base = polarToWorld(75.3, dugDeg, 0.25);
      pushBox(bConcrete, 7.2, 0.4, 2.5, base.x, base.y, base.z, -dugDeg * DEG);
      const bench = polarToWorld(75.5, dugDeg, 0.72);
      pushBox(bDark, 6.2, 0.55, 0.7, bench.x, bench.y, bench.z, -dugDeg * DEG);
      for (const endOff of [-3.3, 3.3]) {
        const ep = polarToWorld(75.3, dugDeg + endOff * 0.76, 1.3);
        pushBox(bDark, 0.08, 1.9, 2.2, ep.x, ep.y, ep.z, -dugDeg * DEG);
      }
      const roof = polarToWorld(75.2, dugDeg, 2.25);
      pushBox(bGlass, 6.8, 0.12, 2.4, roof.x, roof.y, roof.z, -dugDeg * DEG);
    }
  }

  // 2. Per-stand slabs (kept distinct in `slabs` for picking) + architectural shell buckets
  for (const id of STAND_ORDER) {
    const def = STAND_DEFINITIONS[id];
    const a0 = def.startDeg;
    const a1 = def.endDeg; // note: G wraps 346..374 cleanly in continuous angle math
    const span = a1 - a0;

    const addPickableSlab = (sectionId: string, g: TierGeom, padIn: number, padOut: number, mat: THREE.Material) => {
      // Each floor follows its own tier's arc, so the narrower box and upper floors leave the wind gaps open
      const { startDeg: from, endDeg: to } = g;
      const rIn = g.r0 - padIn;
      const rOut = g.r0 + g.rows * g.depth + padOut;
      const yAt = (r: number) => g.h0 + ((r - g.r0) / g.depth) * g.rise - 0.03;
      // G's lower floor is two flanks: the sightscreen bay between them is open down to the ground
      const parts =
        sectionId === 'G-lower'
          ? [
              [from, G_BAY[0]],
              [G_BAY[1], to],
            ]
          : [[from, to]];
      for (const [pFrom, pTo] of parts) {
        const mesh = new THREE.Mesh(
          sectorSurface(
            pFrom,
            pTo,
            rIn,
            yAt(rIn),
            rOut,
            yAt(rOut),
            Math.max(parts.length > 1 ? 6 : 18, Math.round(pTo - pFrom)),
          ),
          mat,
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.sectionId = sectionId;
        scene.add(mesh);
        slabs.push(mesh);
      }
      return { rIn, rOut, yIn: yAt(rIn), yOut: yAt(rOut) };
    };

    const gLower = stadium.geom.get(`${id}-lower`)!;
    const gBox = stadium.geom.get(`${id}-box`)!;
    const gUpper = stadium.geom.get(`${id}-upper`)!;
    const u0 = gUpper.startDeg;
    const u1 = gUpper.endDeg;
    const uSpan = u1 - u0;

    const lowerSlab = addPickableSlab(`${id}-lower`, gLower, 0.55, 0.6, id === 'MCC' ? mccLawnMat : deckMat);
    addPickableSlab(`${id}-box`, gBox, 0.5, 0.5, concreteMat);
    const upperSlab = addPickableSlab(`${id}-upper`, gUpper, 0.5, 0.6, deckMat);

    // The small portions with a floor of their own: I's accessible strip and G Level 1
    for (const part of EXTRA_PORTIONS.filter((p) => p.floor && p.standId === id)) {
      const g = stadium.geom.get(part.id)!;
      const floor = addPickableSlab(part.id, g, 0.6, 0.4, concreteMat);
      const from = g.startDeg;
      const to = g.endDeg;
      // front wall down to whatever is underneath, with a rail along its top
      const base = id === 'G' ? lowerSlab.yOut : 0;
      const front = cylinderArc(floor.rIn, floor.yIn - base, (base + floor.yIn) / 2, from, to, 14);
      bConcrete.push(prep(front));
      front.dispose();
      const rail = cylinderArc(floor.rIn, 0.06, floor.yIn + 0.95, from, to, 14);
      bSilver.push(prep(rail));
      rail.dispose();
      for (let k = 0; k <= 10; k++) {
        const p = polarToWorld(floor.rIn, from + ((to - from) * k) / 10, floor.yIn + 0.48);
        pushBox(bSilver, 0.06, 0.95, 0.06, p.x, p.y, p.z, 0);
      }
    }

    // MCC Lawn white picket fence (198.5°–223.5°) instead of concrete bleacher lip wall
    if (id === 'MCC') {
      const la0 = a0 + 0.5;
      const la1 = a1 - 0.5;
      const rFence = lowerSlab.rIn - 0.4;
      const pickets = 54;
      for (let i = 0; i <= pickets; i++) {
        const deg = la0 + ((la1 - la0) * i) / pickets;
        const p = polarToWorld(rFence, deg, 0.55);
        pushBox(bWhiteFence, 0.07, 1.05, 0.04, p.x, p.y, p.z, -deg * DEG);
      }
      for (const ry of [0.28, 0.85]) {
        const rail = cylinderArc(rFence, 0.05, ry, la0, la1, 18);
        bWhiteFence.push(prep(rail));
        rail.dispose();
      }
      for (const sideDeg of [la0, la1]) {
        for (let k = 0; k <= 12; k++) {
          const r = rFence + (k * 9.5) / 12;
          const p = polarToWorld(r, sideDeg, 0.55);
          pushBox(bWhiteFence, 0.04, 1.05, 0.07, p.x, p.y, p.z, -sideDeg * DEG);
        }
      }
    }

    // F Stand: lower hospitality boxes and the Media room, built on the back of the lower tier
    let lowerBoxFront: number | null = null;
    if (LOWER_BOXES.id.startsWith(`${id}-`)) {
      const g = stadium.geom.get(LOWER_BOXES.id)!;
      const media = LOWER_BOXES.mediaStartDeg;
      const floor = addPickableSlab(LOWER_BOXES.id, g, 0.7, 0.5, concreteMat);
      lowerBoxFront = floor.rIn;
      const tierY = (r: number) => gLower.h0 + ((r - gLower.r0) / gLower.depth) * gLower.rise;
      const floorY = (r: number) => g.h0 + ((r - g.r0) / g.depth) * g.rise;
      const arc = (r: number, bottom: number, top: number, from: number, to: number) =>
        cylinderArc(r, top - bottom, (bottom + top) / 2, from, to, Math.max(8, Math.round(to - from)));
      const add = (bucket: THREE.BufferGeometry[], geo: THREE.BufferGeometry) => {
        bucket.push(prep(geo));
        geo.dispose();
      };

      // Plinth under the front edge, and the Media room's floor beside the boxes
      add(bFascia, arc(floor.rIn, tierY(floor.rIn) - 0.2, floor.yIn, media, g.endDeg));
      add(bConcrete, sectorSurface(media, g.startDeg, floor.rIn, floor.yIn, floor.rOut, floor.yOut, 8));

      // Boxes: glass balustrade in front, glazed lounge behind the seats
      add(bGlass, arc(floor.rIn + 0.05, floor.yIn, floor.yIn + 1, g.startDeg, g.endDeg));
      add(bSilver, arc(floor.rIn + 0.05, floor.yIn + 1, floor.yIn + 1.05, g.startDeg, g.endDeg));

      // One roof over boxes and Media. It starts behind the front box row and stays under the view
      // from the hospitality boxes above.
      const rEave = g.r0 + 1.4;
      const eaveY = 7.4;
      const rEnd = 96.2;
      const endY = 8;
      const roofY = (r: number) => eaveY + ((r - rEave) / (rEnd - rEave)) * (endY - eaveY);
      add(bFascia, sectorSurface(g.startDeg, g.endDeg, rEave, eaveY, rEnd, endY, 14));
      add(bFascia, arc(rEave, eaveY - 0.2, eaveY, g.startDeg, g.endDeg));
      const pane = (r: number, bottom: number, top: number, from: number, to: number, mat: THREE.Material) => {
        const mesh = new THREE.Mesh(arc(r, bottom, top, from, to), mat);
        scene.add(mesh);
        geos.push(mesh.geometry);
      };
      pane(floor.rOut, floor.yOut, roofY(floor.rOut), g.startDeg, g.endDeg, loungeWindowMat);
      for (let k = 0; k <= 8; k++) {
        const deg = g.startDeg + ((g.endDeg - g.startDeg) * k) / 8;
        const p = polarToWorld(floor.rOut - 0.05, deg, (floor.yOut + roofY(floor.rOut)) / 2);
        pushBox(bFascia, 0.12, roofY(floor.rOut) - floor.yOut, 0.14, p.x, p.y, p.z, -deg * DEG);
      }

      // Media: an enclosed, glazed room that comes right to the front
      const rMedia = floor.rIn + 0.4;
      const headY = 6.9;
      add(bConcrete, arc(rMedia, floor.yIn, floor.yIn + 0.25, media, g.startDeg));
      pane(rMedia, floor.yIn + 0.25, headY, media, g.startDeg, mediaWindowMat);
      for (let k = 1; k <= 3; k++) {
        const y = floor.yIn + 0.25 + ((headY - floor.yIn - 0.25) * k) / 4;
        const shelf = new THREE.Mesh(arc(rMedia - 0.07, y, y + 0.12, media + 0.2, g.startDeg - 0.2), mediaShelfMat);
        scene.add(shelf);
        geos.push(shelf.geometry);
      }
      add(bFascia, arc(rMedia - 0.05, headY, headY + 0.2, media, g.startDeg));
      add(bFascia, sectorSurface(media, g.startDeg, rMedia, headY + 0.2, rEnd, endY, 8));
      for (let k = 1; k < 6; k++) {
        const deg = media + ((g.startDeg - media) * k) / 6;
        const p = polarToWorld(rMedia - 0.1, deg, (floor.yIn + headY) / 2);
        pushBox(bSilver, 0.08, headY - floor.yIn, 0.08, p.x, p.y, p.z, -deg * DEG);
      }

      // Walls between the Media room and the boxes, low beside the seats and full height behind
      const steps = 10;
      for (const deg of [media, g.startDeg, (g.startDeg + g.endDeg) / 2, g.endDeg]) {
        const depth = (rEnd - floor.rIn) / steps;
        for (let k = 0; k < steps; k++) {
          const r = floor.rIn + (k + 0.5) * depth;
          const bottom = tierY(r) - 0.3;
          const top = r < rEave ? floorY(r) + 0.9 : roofY(r);
          const p = polarToWorld(r, deg, (bottom + top) / 2);
          pushBox(bConcrete, 0.18, top - bottom, depth, p.x, p.y, p.z, -deg * DEG);
        }
      }
    }

    // Lower front lip wall & rear bowl parapet (continuous across F–C and K–I; split at G sightscreen, skipped on MCC lawn)
    if (id === 'G') {
      for (const [sA, sB] of [
        [a0, G_BAY[0]],
        [G_BAY[1], a1],
      ]) {
        const fw = cylinderArc(lowerSlab.rIn, Math.max(0.6, lowerSlab.yIn + 0.1), lowerSlab.yIn / 2, sA, sB, 10);
        bConcrete.push(prep(fw));
        fw.dispose();
      }
    } else if (id === 'KMK') {
      buildKmkGroundFloor(scene, geos, gLower.startDeg, gLower.endDeg, lowerSlab.rIn, lowerSlab.yIn);
      buildKmkEnds(scene, geos, a0, a1);
    } else if (id !== 'MCC') {
      const fwStart = gLower.startDeg;
      const fwEnd = gLower.endDeg;
      const fwSegs = Math.max(16, Math.round(fwEnd - fwStart));
      const fw = cylinderArc(
        lowerSlab.rIn,
        Math.max(0.6, lowerSlab.yIn + 0.1),
        lowerSlab.yIn / 2,
        fwStart,
        fwEnd,
        fwSegs,
      );
      bConcrete.push(prep(fw));
      fw.dispose();

      // Rear parapet closes the back edge of the continuous lower bowl where upper wind gaps expose the sky
      {
        const rw = cylinderArc(lowerSlab.rOut, 1.1, lowerSlab.yOut + 0.52, fwStart, fwEnd, fwSegs);
        bConcrete.push(prep(rw));
        rw.dispose();
      }
    }

    // White end walls where a connected run of lower tiers stops (H-G-F, E-D-C and K-J-I)
    const runEnd = { H: 'start', F: 'end', E: 'start', C: 'end', I: 'end', K: 'start' }[id as string];
    if (runEnd) {
      const deg = runEnd === 'start' ? gLower.startDeg : gLower.endDeg;
      const steps = 12;
      const depth = (lowerSlab.rOut - lowerSlab.rIn) / steps;
      for (let k = 0; k < steps; k++) {
        const r = lowerSlab.rIn + (k + 0.5) * depth;
        const h = lowerSlab.yIn + ((lowerSlab.yOut - lowerSlab.yIn) * (k + 0.5)) / steps + 0.7;
        const p = polarToWorld(r, deg, h / 2);
        pushBox(bFascia, 0.3, h, depth, p.x, p.y, p.z, -deg * DEG);
      }
    }

    // Close the slivers between G's flanks and its neighbours, so H-G-F reads as one run
    if (id === 'F' || id === 'H') {
      const [from, to] = id === 'F' ? [13.8, gLower.startDeg + 0.2] : [gLower.endDeg - 0.2, 346.2];
      const join = sectorSurface(from, to, lowerSlab.rIn, lowerSlab.yIn, lowerSlab.rOut, lowerSlab.yOut, 2);
      bConcrete.push(prep(join));
      join.dispose();
      const lip = cylinderArc(lowerSlab.rIn, lowerSlab.yIn, lowerSlab.yIn / 2, from, to, 4);
      bConcrete.push(prep(lip));
      lip.dispose();
    }

    // Radial aisle steps + silver tubular handrails (Lower — skip G split & flat MCC lawn)
    const lowerSec = stadium.sectionById.get(`${id}-lower`)!;
    if (id !== 'G' && id !== 'MCC') {
      for (const deg of aisleAnglesDeg(gLower.startDeg, gLower.endDeg, lowerSec.id, lowerSec.blocks)) {
        const aisle = sectorSurface(
          deg - 0.36,
          deg + 0.36,
          lowerSlab.rIn,
          lowerSlab.yIn + 0.04,
          lowerSlab.rOut,
          lowerSlab.yOut + 0.04,
          1,
        );
        bSteps.push(prep(aisle));
        aisle.dispose();

        const p0 = polarToWorld(lowerSlab.rIn + 0.3, deg, lowerSlab.yIn);
        // Handrails stop in front of the lower boxes, which are built over the back of the aisle
        const underBoxes = lowerBoxFront !== null && deg > LOWER_BOXES.mediaStartDeg - 0.5 && deg < LOWER_BOXES.endDeg;
        const rTop = underBoxes ? lowerBoxFront! - 0.3 : lowerSlab.rOut - 0.3;
        const yTop =
          lowerSlab.yIn +
          ((rTop - lowerSlab.rIn) / (lowerSlab.rOut - lowerSlab.rIn)) * (lowerSlab.yOut - lowerSlab.yIn);
        const p1 = polarToWorld(rTop, deg, yTop);
        for (const h of [0.46, 0.92]) {
          pushTube(bSilver, new THREE.Vector3(p0.x, p0.y + h, p0.z), new THREE.Vector3(p1.x, p1.y + h, p1.z), 0.032, 5);
        }
        for (let k = 0; k <= 6; k++) {
          const t = k / 6;
          const rx = p0.x + (p1.x - p0.x) * t;
          const ry = p0.y + (p1.y - p0.y) * t;
          const rz = p0.z + (p1.z - p0.z) * t;
          pushTube(bSilver, new THREE.Vector3(rx, ry, rz), new THREE.Vector3(rx, ry + 0.94, rz), 0.025, 5);
        }
      }
    }

    // Upper radial aisle steps + silver handrails (capped every 2nd aisle on 10-block KMK)
    const upperSec = stadium.sectionById.get(`${id}-upper`)!;
    const uAisles = aisleAnglesDeg(u0, u1, upperSec.id, upperSec.blocks);
    for (let idx = 0; idx < uAisles.length; idx++) {
      const deg = uAisles[idx];
      const aisle = sectorSurface(
        deg - 0.3,
        deg + 0.3,
        upperSlab.rIn,
        upperSlab.yIn + 0.04,
        upperSlab.rOut,
        upperSlab.yOut + 0.04,
        1,
      );
      bSteps.push(prep(aisle));
      aisle.dispose();

      if (upperSec.blocks >= 8 && idx % 2 === 1) continue;
      const p0 = polarToWorld(upperSlab.rIn + 0.25, deg, upperSlab.yIn);
      const p1 = polarToWorld(upperSlab.rOut - 0.25, deg, upperSlab.yOut);
      pushTube(
        bSilver,
        new THREE.Vector3(p0.x, p0.y + 0.88, p0.z),
        new THREE.Vector3(p1.x, p1.y + 0.88, p1.z),
        0.028,
        5,
      );
      for (let k = 0; k <= 4; k++) {
        const t = k / 4;
        const rx = p0.x + (p1.x - p0.x) * t;
        const ry = p0.y + (p1.y - p0.y) * t;
        const rz = p0.z + (p1.z - p0.z) * t;
        pushTube(bSilver, new THREE.Vector3(rx, ry, rz), new THREE.Vector3(rx, ry + 0.9, rz), 0.024, 5);
      }
    }

    // Middle tier: Hospitality balcony glazed at the back (C–K) vs. Open 2-level balcony pavilion (KMK / MCC)
    const soffitY = gBox.h0 - 0.55;
    const boxTopY = gUpper.h0 - 0.2;
    const rGlass = gBox.r0 - 1.6;
    const rBack = gBox.r0 + 3.3;
    // Nothing in front of the upper deck may rise above its front row's line to the boundary, or it hides the pitch.
    const upperEyeY = gUpper.h0 + 1.12;
    const sightLimit = (r: number) => upperEyeY - ((gUpper.r0 - r) * upperEyeY) / (gUpper.r0 - BOUNDARY_RADIUS_M);
    const enclosed = def.roofType === 'ptfe_quad';
    // Front edge of the hospitality roof, which slopes up from here to the upper deck. Over the C–K boxes it
    // starts behind their front row, so it stays above every box seat's view.
    // MCC's Level 3 is an open balcony, so its roof starts well behind the chairs
    const rLip = enclosed ? gBox.r0 + 0.5 : gBox.r0 + 3;
    const lipY = Math.min(boxTopY - 0.15, sightLimit(rLip) - 0.1);
    if (!enclosed) {
      const glazing = cylinderArc(rLip, lipY - soffitY, (soffitY + lipY) / 2, a0 + 0.6, a1 - 0.6, 20);
      bDark.push(prep(glazing));
      glazing.dispose();
    }

    // Close open concourse deck behind short lower bowls (e.g. G 8-row sightscreen plaza, KMK/MCC setbacks)
    if (lowerSlab.rOut < rBack + 0.2) {
      for (const [dA, dB] of id === 'G'
        ? [
            [a0 + 0.2, G_BAY[0]],
            [G_BAY[1], a1 - 0.2],
          ]
        : [[gLower.startDeg + 0.2, gLower.endDeg - 0.2]]) {
        const cd = sectorSurface(
          dA,
          dB,
          lowerSlab.rOut - 0.1,
          lowerSlab.yOut,
          rBack + 0.6,
          lowerSlab.yOut,
          Math.max(6, Math.round(dB - dA)),
        );
        (id === 'G' ? bDark : bDeck).push(prep(cd));
        cd.dispose();
      }

      const plazaH = soffitY - lowerSlab.yOut + 0.3;
      const cw = cylinderArc(
        rBack,
        plazaH,
        (lowerSlab.yOut + soffitY) / 2,
        a0 + 0.3,
        a1 - 0.3,
        Math.max(16, Math.round(span)),
      );
      // G Stand's recessed sightscreen wall is painted matte charcoal-black (matches TNCA drone footage)
      (id === 'G' ? bDark : bConcrete).push(prep(cw));
      cw.dispose();

      if (id === 'G') {
        const [bayA, bayB] = G_BAY;
        // The black wall runs down to the ground in the bay, over a bare earth apron where the rollers park
        const foot = cylinderArc(rBack, lowerSlab.yOut, lowerSlab.yOut / 2, bayA, bayB, 14);
        bDark.push(prep(foot));
        foot.dispose();
        const apron = new THREE.Mesh(
          sectorSurface(bayA, bayB, 73.8, 0.06, rBack, 0.06, 14),
          new THREE.MeshLambertMaterial({ color: 0xa98a66, side: THREE.DoubleSide }),
        );
        apron.receiveShadow = true;
        scene.add(apron);
        geos.push(apron.geometry);

        // White cheek walls closing the inner ends of the two lower blocks, following their rake
        const cheeks = 10;
        const cheekD = (lowerSlab.rOut - lowerSlab.rIn) / cheeks;
        for (let k = 0; k < cheeks; k++) {
          const r = lowerSlab.rIn + (k + 0.5) * cheekD;
          const h = lowerSlab.yIn + ((lowerSlab.yOut - lowerSlab.yIn) * (k + 0.5)) / cheeks + 0.7;
          for (const deg of [bayA, bayB]) {
            const p = polarToWorld(r, deg, h / 2);
            pushBox(bFascia, 0.3, h, cheekD, p.x, p.y, p.z, -deg * DEG);
          }
        }

        // Door, two roller carts, and between G and F the small black screen and the teal doorway
        // (radius, degrees, width, height, depth, colour)
        for (const [r, deg, w, h, d, color] of [
          [rBack - 0.15, 354.6, 1.9, 2.4, 0.2, 0x2f353f],
          [76, 8.6, 1.7, 0.9, 1.1, 0x8a3b3a],
          [76, 19.8, 1.7, 0.9, 1.1, 0x8a3b3a],
          [76.6, 12.6, 4.2, 2.7, 0.3, 0x0e1013],
          [76.6, 17.2, 3.6, 2.8, 0.5, 0xeef0f2],
          [76.3, 17.2, 2.4, 2.3, 0.3, 0x2c7a7b],
        ]) {
          const p = polarToWorld(r, deg, h / 2);
          const item = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
          item.position.set(p.x, p.y, p.z);
          item.rotation.y = -deg * DEG;
          item.castShadow = true;
          scene.add(item);
          geos.push(item.geometry);
        }
      }

      if (id === 'G') {
        // Wing walls beside the sightscreen, stepped down towards the field to stay under the upper deck's view
        const steps = 8;
        const stepD = (rBack - lowerSlab.rOut + 0.6) / steps;
        for (let k = 0; k < steps; k++) {
          const rStart = lowerSlab.rOut - 0.3 + k * stepD;
          const top = Math.min(soffitY + 0.15, sightLimit(rStart) - 0.1);
          const h = top - lowerSlab.yOut;
          for (const edgeDeg of [a0 + 0.45, a1 - 0.45]) {
            const wp = polarToWorld(rStart + stepD / 2, edgeDeg, lowerSlab.yOut + h / 2);
            pushBox(bConcrete, 0.85, h, stepD, wp.x, wp.y, wp.z, -edgeDeg * DEG);
          }
        }
      }
    }

    const sf = sectorSurface(
      u0 + 0.3,
      u1 - 0.3,
      rGlass - 0.9,
      soffitY,
      rBack + 0.8,
      soffitY,
      Math.max(16, Math.round(uSpan)),
    );
    bSoffit.push(prep(sf));
    sf.dispose();

    // Below the soffit on C–K, where a raised edge would hide the boundary from the box seats.
    const sn = cylinderArc(
      rGlass - 0.9,
      0.52,
      soffitY + (enclosed ? -0.26 : 0.26),
      u0 + 0.3,
      u1 - 0.3,
      Math.max(16, Math.round(uSpan)),
    );
    bConcrete.push(prep(sn));
    sn.dispose();

    const colCount = Math.max(4, Math.round(uSpan / 6.5));
    const colAt = Math.min(1, Math.max(0, (gBox.r0 + 0.4 - lowerSlab.rIn) / (lowerSlab.rOut - lowerSlab.rIn)));
    const colBaseY = lowerSlab.yIn + (lowerSlab.yOut - lowerSlab.yIn) * colAt - 0.15;
    for (let k = 0; id !== 'G' && k < colCount; k++) {
      const deg = u0 + 2.2 + ((uSpan - 4.4) * k) / (colCount - 1);
      const colPos = polarToWorld(gBox.r0 + 0.4, deg, 0);
      const colH = soffitY - colBaseY;
      const cg = new THREE.CylinderGeometry(0.6, 0.65, colH, 12);
      const cmat = new THREE.Matrix4().makeTranslation(colPos.x, colBaseY + colH / 2, colPos.z);
      bConcrete.push(prep(cg, cmat));
      cg.dispose();

      const ribPos = polarToWorld(gBox.r0 + 0.4, deg, soffitY - 0.45);
      pushBox(bConcrete, 0.72, 0.9, 6.0, ribPos.x, ribPos.y, ribPos.z, -deg * DEG);
    }

    // Back wall of box / pavilion recess
    const bw = cylinderArc(
      rBack,
      boxTopY - soffitY,
      (soffitY + boxTopY) / 2,
      u0 + 0.4,
      u1 - 0.4,
      Math.max(16, Math.round(uSpan)),
    );
    bConcrete.push(prep(bw));
    bw.dispose();

    // End concrete piers framing the hospitality deck
    for (const edgeDeg of [u0 + 0.8, u1 - 0.8]) {
      const p = polarToWorld((rGlass + rBack) / 2, edgeDeg, (soffitY - 0.5 + lipY) / 2);
      pushBox(bConcrete, 1.05, lipY - soffitY + 0.5, 5.0, p.x, p.y, p.z, -edgeDeg * DEG);
    }

    if (enclosed) {
      // C–K: an open balcony with a glass balustrade, and the glazed lounge behind the seats
      const rWindow = rBack - 0.6;
      const windowH = boxTopY - soffitY;
      const gw = cylinderArc(
        rWindow,
        windowH,
        soffitY + windowH / 2,
        u0 + 0.9,
        u1 - 0.9,
        Math.max(18, Math.round(uSpan)),
      );
      bGlass.push(prep(gw));
      gw.dispose();

      const mullions = Math.max(10, Math.round(uSpan / 2.2));
      for (let m = 0; m <= mullions; m++) {
        const deg = u0 + 0.9 + ((uSpan - 1.8) * m) / mullions;
        const mp = polarToWorld(rWindow - 0.04, deg, soffitY + windowH / 2);
        pushBox(bDark, 0.1, windowH, 0.14, mp.x, mp.y, mp.z, -deg * DEG);
      }

      // Kept just under the front box row's line to the boundary
      const rRail = gBox.r0 - 0.7;
      const railH = 1.05;
      const balustrade = cylinderArc(
        rRail,
        railH,
        soffitY + railH / 2,
        u0 + 0.9,
        u1 - 0.9,
        Math.max(18, Math.round(uSpan)),
      );
      bGlass.push(prep(balustrade));
      balustrade.dispose();
      const rail = cylinderArc(
        rRail,
        0.045,
        soffitY + railH + 0.02,
        u0 + 0.9,
        u1 - 0.9,
        Math.max(18, Math.round(uSpan)),
      );
      bSilver.push(prep(rail));
      rail.dispose();

      // G: open chairs on the west third only; the rest is glazed suites behind a white parapet
      if (id === 'G') {
        const from = u0 + uSpan * 0.38;
        const rSuite = gBox.r0 - 0.65;
        const sillY = soffitY + 1.05;
        const parapet = cylinderArc(rSuite, 0.95, soffitY + 0.5, from, u1 - 0.9, 16);
        bFascia.push(prep(parapet));
        parapet.dispose();
        const pane = new THREE.Mesh(
          cylinderArc(rSuite, lipY - sillY, (sillY + lipY) / 2, from, u1 - 0.9, 16),
          suiteWindowMat,
        );
        scene.add(pane);
        geos.push(pane.geometry);
        for (let m = 0; m <= 8; m++) {
          const deg = from + ((u1 - 0.9 - from) * m) / 8;
          const mp = polarToWorld(rSuite - 0.03, deg, (sillY + lipY) / 2);
          pushBox(bFascia, 0.12, lipY - sillY, 0.16, mp.x, mp.y, mp.z, -deg * DEG);
        }
      }

      // Configurable per-match LED/fascia banner along the C–K hospitality soffit nose (kept below soffitY)
      if (standBannerMat) {
        const bMesh = new THREE.Mesh(
          cylinderArc(rGlass - 0.94, 0.95, soffitY - 0.48, u0 + 0.5, u1 - 0.5, Math.max(16, Math.round(uSpan))),
          standBannerMat,
        );
        scene.add(bMesh);
        geos.push(bMesh.geometry);
      }
    } else if (id === 'KMK') {
      // KMK: one open balcony of chairs, with the stand name and match banners along its nose
      const balY = soffitY + 0.3;
      const height = Math.max(0.3, Math.min(1.0, sightLimit(rGlass - 0.45) - balY - 0.05));
      const balGlass = cylinderArc(rGlass - 0.45, height, balY + height / 2, a0 + 0.8, a1 - 0.8, 40);
      bGlass.push(prep(balGlass));
      balGlass.dispose();
      const balRail = cylinderArc(rGlass - 0.45, 0.045, balY + height + 0.02, a0 + 0.8, a1 - 0.8, 40);
      bSilver.push(prep(balRail));
      balRail.dispose();
      for (let k = 0; k <= 16; k++) {
        const deg = u0 + 1 + ((uSpan - 2) * k) / 16;
        const top = Math.min(lipY, sightLimit(gBox.r0 - 0.9) - 0.1);
        const p = polarToWorld(gBox.r0 - 0.9, deg, (soffitY + top) / 2);
        pushBox(bFascia, 0.18, top - soffitY, 0.18, p.x, p.y, p.z, -deg * DEG);
      }

      if (kmkBannerMat) {
        const ban = new THREE.Mesh(
          cylinderArc(rGlass - 0.95, 1.2, soffitY - 0.3, a0 + 0.5, a1 - 0.5, 54),
          kmkBannerMat,
        );
        scene.add(ban);
        geos.push(ban.geometry);
      }
    } else {
      // MCC single Level 3 hospitality balcony (MCC Box 1–8) with 7 box dividers, glass balustrade & skybridge banner
      const balY = soffitY + 0.35;
      const height = Math.max(0.3, Math.min(1.0, sightLimit(rGlass - 0.45) - balY - 0.05));
      const balGlass = cylinderArc(rGlass - 0.45, height, balY + height / 2, a0 + 0.8, a1 - 0.8, 16);
      bGlass.push(prep(balGlass));
      balGlass.dispose();
      const balRail = cylinderArc(rGlass - 0.45, 0.045, balY + height + 0.02, a0 + 0.8, a1 - 0.8, 16);
      bSilver.push(prep(balRail));
      balRail.dispose();

      // 7 partition walls separating MCC Box 1–8
      for (let b = 1; b < 8; b++) {
        const bDeg = a0 + 1.0 + ((span - 2.0) * b) / 8;
        const bp = polarToWorld((rGlass + rBack) / 2, bDeg, (soffitY + boxTopY) / 2);
        pushBox(bConcrete, 0.14, boxTopY - soffitY - 0.4, 4.4, bp.x, bp.y, bp.z, -bDeg * DEG);
      }

      if (standBannerMat && lowerBannerMat) {
        const mccBan = new THREE.Mesh(
          cylinderArc(rGlass - 0.64, 0.9, soffitY - 0.1, a0 + 0.6, a1 - 0.6, 16),
          standBannerMat,
        );
        const bridgeBan = new THREE.Mesh(cylinderArc(93.55, 0.85, 13, 195.4, 198.6, 4), lowerBannerMat);
        scene.add(mccBan, bridgeBan);
        geos.push(mccBan.geometry, bridgeBan.geometry);
      }
    }

    // Sloped roof from the hospitality lip up to the upper deck, with a slim kerb at each edge
    const arcSegments = Math.max(16, Math.round(uSpan));
    const roof = sectorSurface(u0 + 0.4, u1 - 0.4, rLip, lipY, upperSlab.rIn, upperSlab.yIn - 0.02, arcSegments);
    bDark.push(prep(roof));
    roof.dispose();
    for (const [r, top] of [
      [rLip, lipY],
      [upperSlab.rIn, upperSlab.yIn],
    ]) {
      const kerb = cylinderArc(r, 0.3, top - 0.15, u0 + 0.3, u1 - 0.3, arcSegments);
      bFascia.push(prep(kerb));
      kerb.dispose();
    }

    // Upper-tier stair mouths: a white surround with a dark opening facing the pitch, one per aisle
    {
      const rMouth = upperSlab.rIn + (upperSlab.rOut - upperSlab.rIn) * 0.34;
      const rise = (upperSlab.yOut - upperSlab.yIn) / (upperSlab.rOut - upperSlab.rIn);
      const floorY = upperSlab.yIn + (rMouth - upperSlab.rIn) * rise;
      // KMK shows seven wide openings across its terrace
      const mouths =
        id === 'KMK'
          ? Array.from({ length: 7 }, (_, k) => uAisles[Math.round(((k + 0.5) * uAisles.length) / 7 - 0.5)])
          : uAisles;
      const wide = id === 'KMK' ? 1.3 : 1;
      for (const deg of mouths) {
        const box = (bucket: THREE.BufferGeometry[], w: number, h: number, d: number, side: number, y: number) => {
          const p = polarToWorld(rMouth + d / 2, deg + side / rMouth / DEG, y);
          pushBox(bucket, w, h, d, p.x, p.y, p.z, -deg * DEG);
        };
        box(bDark, 1.3 * wide, 1.7, 1.6, 0, floorY + 0.85);
        for (const side of [-0.85, 0.85]) box(bFascia, 0.4 * wide, 2.1, 2.2, side * wide, floorY + 1.05);
        box(bFascia, 2.1 * wide, 0.35, 2.2, 0, floorY + 1.95);
      }
    }

    if (id === 'G') {
      for (let k = 0; k < 7; k++) {
        const deg = u0 + (uSpan * (k + 0.5)) / 7;
        const p = polarToWorld(upperSlab.rOut - 0.4, deg, upperSlab.yOut + 0.75);
        pushBox(bDark, 3.6, 1.1, 0.7, p.x, p.y, p.z, -deg * DEG);
      }
    }

    // Upper-deck safety grill: posts with a top and a middle bar, open enough to see through
    const rRailU = upperSlab.rIn + 0.05;
    const yRailU = upperSlab.yIn + 0.94;
    const topRailU = cylinderArc(rRailU, 0.048, yRailU, u0 + 0.8, u1 - 0.8, arcSegments);
    bSilver.push(prep(topRailU));
    topRailU.dispose();
    const midRailU = cylinderArc(rRailU, 0.03, upperSlab.yIn + 0.48, u0 + 0.8, u1 - 0.8, arcSegments);
    bSilver.push(prep(midRailU));
    midRailU.dispose();

    const railPosts = Math.max(14, Math.round(uSpan / 1.5));
    for (let k = 0; k <= railPosts; k++) {
      const deg = u0 + 0.8 + ((uSpan - 1.6) * k) / railPosts;
      const p = polarToWorld(rRailU, deg, upperSlab.yIn);
      pushTube(bDark, new THREE.Vector3(p.x, p.y, p.z), new THREE.Vector3(p.x, yRailU, p.z), 0.024, 4);
    }

    // 3. Tensile PTFE Canopy + Arched Steel Ridge Trusses + Outrigger Y-Struts + Masts
    // Drone and ground views: C–K have one scalloped canopy with four crests on two masts. KMK and MCC keep
    // a mast at every crest (5 and 2).
    const roofBays: Record<string, number> = { KMK: 8, MCC: 2 };
    const tents = roofBays[id] ?? 4;
    const twinMast = enclosed || id === 'MCC';
    const overhang = enclosed ? 0.7 : id === 'MCC' ? 1.5 : 0;
    const crests = enclosed
      ? { dip: 2, lift: 1.6, swell: 3.4, ends: true }
      : id === 'MCC'
        ? { dip: 0, lift: 0.6, swell: 2.2, ends: true }
        : { dip: 1.2, lift: 1.2, swell: 2.4 };
    if (id === 'KMK') {
      for (let k = 0; k < tents; k++) {
        const deg = u0 + (uSpan * (k + 0.5)) / tents;
        const r = def.roofInnerRadiusM + (def.roofOuterRadiusM - def.roofInnerRadiusM) * 0.75;
        const p = polarToWorld(r, deg, def.roofHeightM + 2.2);
        const cap = new THREE.CylinderGeometry(0.9, 1.5, 0.8, 10);
        bTruss.push(prep(cap, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
        cap.dispose();
      }
    }
    const roofG = tentRoof(
      u0 - overhang,
      u1 + overhang,
      def.roofInnerRadiusM,
      def.roofOuterRadiusM,
      def.roofHeightM,
      tents,
      crests,
    );
    bRoofTop.push(prep(roofG));
    bRoofUnder.push(prep(roofG));
    roofG.dispose();

    if (twinMast) {
      const rMast = (upperSlab.rIn + upperSlab.rOut) / 2;
      const footY = (upperSlab.yIn + upperSlab.yOut) / 2;
      const headY = def.roofHeightM + 0.5;
      const tipY = def.roofHeightM + 9;
      const heads = [0.18, 0.82].map((f) => {
        const deg = u0 + uSpan * f;
        const p = polarToWorld(rMast, deg, 0);
        const foot = new THREE.Vector3(p.x, footY, p.z);
        const head = new THREE.Vector3(p.x, headY, p.z);
        const tip = new THREE.Vector3(p.x, tipY, p.z);
        pushTube(bTruss, foot, head, 0.38, 8);
        pushTube(bTruss, head, tip, 0.2, 6);
        for (const df of [-0.18, 0, 0.18]) {
          for (const [r, y] of [
            [def.roofInnerRadiusM, def.roofHeightM - 3.5],
            [def.roofOuterRadiusM - 1, def.roofHeightM + 0.5],
          ]) {
            const edge = polarToWorld(r, deg + uSpan * df, y);
            cablePts.push(tip.x, tip.y, tip.z, edge.x, edge.y, edge.z);
          }
        }
        return head;
      });
      pushTube(bTruss, heads[0], heads[1], 0.16, 5);

      if (enclosed) {
        const stay = [0.18, 0.393, 0.607, 0.82].map((f, i) => {
          const outer = i === 0 || i === 3;
          return polarToWorld(rMast, u0 + uSpan * f, def.roofHeightM + (outer ? 9 : 6.2));
        });
        for (let i = 1; i < stay.length; i++) {
          const [p, q] = [stay[i - 1], stay[i]];
          cablePts.push(p.x, p.y, p.z, q.x, q.y, q.z);
        }
      }

      // One light rib under each crest; MCC's flatter canopy shows five evenly spaced ones
      const ribs =
        id === 'MCC'
          ? [0, 0.25, 0.5, 0.75, 1]
          : Array.from({ length: tents }, (_, k) => 0.18 + (0.64 * k) / (tents - 1));
      for (const f of ribs) {
        const a = u0 + uSpan * f;
        const from = polarToWorld(def.roofInnerRadiusM + 1.5, a, def.roofHeightM - 3.6);
        const to = polarToWorld(def.roofOuterRadiusM - 1.5, a, def.roofHeightM + 1.6);
        pushTube(bTruss, new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(to.x, to.y, to.z), 0.12, 5);
      }
    }

    for (let k = 0; !twinMast && k < tents; k++) {
      const f = (k + 0.5) / tents;
      const a = u0 + uSpan * f;
      const mastBase = polarToWorld(def.roofOuterRadiusM * 0.93, a, def.roofHeightM - 4);
      const mastTopY = def.roofHeightM + (id === 'KMK' ? 5.5 : 12.2);
      const mastBotY = upperSlab.yOut - 4;
      const mastGeo = new THREE.CylinderGeometry(0.45, 0.7, mastTopY - mastBotY, 8);
      const mMat = new THREE.Matrix4().makeTranslation(mastBase.x, (mastTopY + mastBotY) / 2, mastBase.z);
      bTruss.push(prep(mastGeo, mMat));
      mastGeo.dispose();

      // Outrigger pipe strut extending slightly past canopy front edge
      const strutIn = polarToWorld(def.roofOuterRadiusM - 6, a, def.roofHeightM + 3.2);
      const strutOut = polarToWorld(def.roofOuterRadiusM + 2.5, a, def.roofHeightM + 3.7);
      pushTube(
        bTruss,
        new THREE.Vector3(strutIn.x, strutIn.y, strutIn.z),
        new THREE.Vector3(strutOut.x, strutOut.y, strutOut.z),
        0.21,
        6,
      );

      // Diagonal V/Y-outrigger struts fanning forward & sideways from mast collar to bay edges
      const collar = polarToWorld(def.roofOuterRadiusM * 0.93, a, upperSlab.yOut + 1.8);
      for (const side of [-0.42, 0.42]) {
        const edgeA = u0 + uSpan * ((k + 0.5 + side) / tents);
        const edgePt = polarToWorld(def.roofInnerRadiusM + 5.5, edgeA, def.roofHeightM - 3.6);
        pushTube(
          bTruss,
          new THREE.Vector3(collar.x, collar.y, collar.z),
          new THREE.Vector3(edgePt.x, edgePt.y, edgePt.z),
          0.16,
          5,
        );
      }

      // Curved radial steel arch truss under each canopy bay
      const archSteps = 5;
      const prevTop: THREE.Vector3[] = [];
      const prevBot: THREE.Vector3[] = [];
      for (let j = 0; j <= archSteps; j++) {
        const t = j / archSteps;
        const rr = def.roofInnerRadiusM + 1.5 + (def.roofOuterRadiusM - def.roofInnerRadiusM - 3) * t;
        const yTop = def.roofHeightM - 3.6 + t * 3.8 + (1.5 + 5.2 * t) * Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.5);
        const yBot = yTop - 1.3 * Math.sin(t * Math.PI);
        const pt = polarToWorld(rr, a, yTop);
        const pb = polarToWorld(rr, a, yBot);
        const vt = new THREE.Vector3(pt.x, pt.y, pt.z);
        const vb = new THREE.Vector3(pb.x, pb.y, pb.z);
        prevTop.push(vt);
        prevBot.push(vb);
        if (j > 0) {
          pushTube(bTruss, prevTop[j - 1], vt, 0.13, 5);
          pushTube(bTruss, prevBot[j - 1], vb, 0.11, 5);
          pushTube(bTruss, prevBot[j - 1], vt, 0.075, 4);
        }
      }

      for (const df of [-0.13, 0.13]) {
        const aa = u0 + uSpan * (f + df);
        const front = polarToWorld(def.roofOuterRadiusM, aa, def.roofHeightM + 0.5);
        const back = polarToWorld(def.roofInnerRadiusM, aa, def.roofHeightM - 3.5);
        cablePts.push(
          mastBase.x,
          mastTopY,
          mastBase.z,
          front.x,
          front.y,
          front.z,
          mastBase.x,
          mastTopY,
          mastBase.z,
          back.x,
          back.y,
          back.z,
        );
        const low = polarToWorld(def.roofOuterRadiusM - 5.2, aa, boxTopY + 1);
        pushTube(bDark, new THREE.Vector3(front.x, front.y, front.z), new THREE.Vector3(low.x, low.y, low.z), 0.08, 4);
      }

      // Horizontal tie-beam joining adjacent roof mast collars across each bay (matches NVA & MCC render)
      if (k > 0) {
        const prevA = u0 + uSpan * ((k - 0.5) / tents);
        const prevCollar = polarToWorld(def.roofOuterRadiusM * 0.93, prevA, upperSlab.yOut + 1.8);
        pushTube(
          bTruss,
          new THREE.Vector3(prevCollar.x, prevCollar.y, prevCollar.z),
          new THREE.Vector3(collar.x, collar.y, collar.z),
          0.16,
          5,
        );
      }
    }
  }

  // Add merged structural meshes (~11 draw calls total for the entire stadium architecture)
  const addMerged = (
    parent: THREE.Object3D,
    bucket: THREE.BufferGeometry[],
    mat: THREE.Material,
    castShadow: boolean,
    receiveShadow: boolean,
    renderOrder = 0,
  ) => {
    const geo = mergeBucket(bucket);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.renderOrder = renderOrder;
    parent.add(mesh);
    return geo;
  };

  geos.push(addMerged(scene, bConcrete, concreteMat, true, true));
  geos.push(addMerged(scene, bWhiteFence, whiteFenceMat, true, true));
  geos.push(addMerged(scene, bDeck, deckMat, false, true));
  geos.push(addMerged(scene, bSteps, stepMat, false, true));
  geos.push(addMerged(scene, bSoffit, soffitWarmMat, true, true));
  geos.push(addMerged(scene, bFascia, fasciaMat, true, true));
  geos.push(addMerged(scene, bDark, darkMetalMat, true, false));
  geos.push(addMerged(scene, bSilver, silverRailMat, true, false));
  geos.push(addMerged(scene, bGlass, glassMat, false, false, 2));

  geos.push(addMerged(roofsGroup, bRoofTop, roofTopMat, true, false));
  geos.push(addMerged(roofsGroup, bRoofUnder, roofUnderMat, false, true));
  geos.push(addMerged(roofsGroup, bTruss, trussMat, true, false));

  const cableGeo = new THREE.BufferGeometry();
  cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePts, 3));
  roofsGroup.add(new THREE.LineSegments(cableGeo, cableMat));
  geos.push(cableGeo);

  return {
    setAtmosphere(night: boolean) {
      concreteMat.color.setHex(night ? 0x5c6472 : 0xdad5cc);
      deckMat.color.setHex(night ? 0x3b4351 : 0xc6c0b6);
      stepMat.color.setHex(night ? 0x333a47 : 0xb0aba2);
      soffitWarmMat.color.setHex(night ? 0x5a5751 : 0xd8cdb8);
      fasciaMat.color.setHex(night ? 0x626975 : 0xe6e2d8);
      trussMat.color.setHex(night ? 0x8a92a0 : 0xe8edf2);
      roofTopMat.color.setHex(night ? 0xb4bcc6 : 0xf4f1ea);
      roofUnderMat.color.setHex(night ? 0x8e8677 : 0xe6decb);
      glassMat.envMapIntensity = night ? 0.35 : 1.75;
    },
    dispose() {
      for (const g of geos) g.dispose();
      [
        concreteMat,
        deckMat,
        stepMat,
        soffitWarmMat,
        fasciaMat,
        darkMetalMat,
        silverRailMat,
        glassMat,
        trussMat,
        roofTopMat,
        roofUnderMat,
        cableMat,
        mccLawnMat,
        whiteFenceMat,
        ...bannerMaterials,
      ].forEach((m) => m.dispose());
      bannerMaterials.forEach((m) => m.map?.dispose());
    },
  };
}
