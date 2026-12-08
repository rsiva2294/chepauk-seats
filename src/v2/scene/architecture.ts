import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STAND_DEFINITIONS, STAND_ORDER } from '../../data/chepaukData';
import { polarToWorld } from '../../engine/stadiumLayout';
import { LOWER_BOXES, type Stadium, type TierGeom } from '../seats';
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
): THREE.BufferGeometry {
  const seg = tents * 10;
  const rows = 6;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const f = i / seg;
    const a = (startDeg + (endDeg - startDeg) * f) * DEG;
    const peak = 0.5 + 0.5 * Math.cos((f * tents - 0.5) * Math.PI * 2);
    const sa = Math.sin(a);
    const ca = -Math.cos(a);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const r = rIn + (rOut - rIn) * t - (1 - peak) * 5 * t * t;
      const y =
        h - 4 + t * 4 + peak * (1.5 + 5.5 * t) * Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.5) - (1 - peak) * 1.4 * t;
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
  const usableStart = startDeg + 1.2;
  const usableEnd = endDeg - 1.2;
  const usableSpan = usableEnd - usableStart;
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
  const cableMat = new THREE.LineBasicMaterial({ color: 0x5d6470 });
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
  const loungeAwningMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.58,
    metalness: 0.04,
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
  const bLawn: THREE.BufferGeometry[] = [];
  const bWhiteFence: THREE.BufferGeometry[] = [];
  const bLounge: THREE.BufferGeometry[] = [];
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

    // Perimeter steel picket fence around C–G and I–K stands; H Lower Lawn uses a low club rail, South pavilion apron (KMK & MCC, 142°–224°) is open
    for (const [fenceFrom, fenceTo] of [
      [-136, -44],
      [-16, 142],
    ]) {
      const pickets = Math.round((760 * (fenceTo - fenceFrom)) / 360);
      for (let i = 0; i <= pickets; i++) {
        const deg = fenceFrom + ((fenceTo - fenceFrom) * i) / pickets;
        const p = polarToWorld(73.42, deg, 0.82);
        pushBox(bDark, 0.032, 1.56, 0.032, p.x, p.y, p.z, -deg * DEG);
      }
      for (const ry of [0.78, 1.55]) {
        const rl = cylinderArc(73.42, 0.035, ry, fenceFrom, fenceTo, Math.max(16, Math.round(fenceTo - fenceFrom)));
        bDark.push(prep(rl));
        rl.dispose();
      }
    }

    // Home & Away player dugouts on the South apron flanking the KMK sightscreen (matches BBL / drone views)
    for (const dugDeg of [169.5, 190.5]) {
      const base = polarToWorld(76.2, dugDeg, 0.25);
      pushBox(bConcrete, 7.2, 0.4, 2.5, base.x, base.y, base.z, -dugDeg * DEG);
      const bench = polarToWorld(76.4, dugDeg, 0.72);
      pushBox(bDark, 6.2, 0.55, 0.7, bench.x, bench.y, bench.z, -dugDeg * DEG);
      for (const endOff of [-3.3, 3.3]) {
        const ep = polarToWorld(76.2, dugDeg + endOff * 0.76, 1.3);
        pushBox(bDark, 0.08, 1.9, 2.2, ep.x, ep.y, ep.z, -dugDeg * DEG);
      }
      const roof = polarToWorld(76.1, dugDeg, 2.25);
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
      const [from, to] = [g.startDeg, g.endDeg];
      const rIn = g.r0 - padIn;
      const rOut = g.r0 + g.rows * g.depth + padOut;
      const yAt = (r: number) => g.h0 + ((r - g.r0) / g.depth) * g.rise - 0.03;
      const mesh = new THREE.Mesh(
        sectorSurface(from, to, rIn, yAt(rIn), rOut, yAt(rOut), Math.max(18, Math.round(to - from))),
        mat,
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.sectionId = sectionId;
      scene.add(mesh);
      slabs.push(mesh);
      return { rIn, rOut, yIn: yAt(rIn), yOut: yAt(rOut) };
    };

    const gLower = stadium.geom.get(`${id}-lower`)!;
    const gBox = stadium.geom.get(`${id}-box`)!;
    const gUpper = stadium.geom.get(`${id}-upper`)!;

    const lowerSlab = addPickableSlab(
      `${id}-lower`,
      gLower,
      0.55,
      0.6,
      id === 'MCC' || id === 'H' ? mccLawnMat : deckMat,
    );
    addPickableSlab(`${id}-box`, gBox, 0.5, 0.5, concreteMat);
    const upperSlab = addPickableSlab(`${id}-upper`, gUpper, 0.5, 0.6, deckMat);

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

    // H Lower Hospitality Lawn + patio tables + bright-yellow H Hospitality Lounge I & II awnings
    if (id === 'H') {
      const ha0 = a0 + 0.5;
      const ha1 = a1 - 0.5;
      const hSpan = ha1 - ha0;
      const rFence = lowerSlab.rIn - 0.35;
      const rLoungeFront = lowerSlab.rOut + 0.1;
      const rLoungeBack = gBox.r0 + 2.8;

      // Low perimeter rail & patio apron behind the turf
      const fencePosts = 22;
      for (let i = 0; i <= fencePosts; i++) {
        const deg = ha0 + (hSpan * i) / fencePosts;
        const p = polarToWorld(rFence, deg, 0.48);
        pushBox(bWhiteFence, 0.06, 0.92, 0.04, p.x, p.y, p.z, -deg * DEG);
      }
      for (const ry of [0.28, 0.86]) {
        const rail = cylinderArc(rFence, 0.045, ry, ha0, ha1, 18);
        bWhiteFence.push(prep(rail));
        rail.dispose();
      }
      const patio = sectorSurface(ha0, ha1, rLoungeFront - 0.2, 0.25, rLoungeBack + 0.6, 0.25, 18);
      bDeck.push(prep(patio));
      patio.dispose();

      // Outdoor dining patio tables arranged across the green lawn (matches drone footage)
      for (const rTab of [78.4, 82.6]) {
        for (let t = 0; t < 5; t++) {
          const tDeg = ha0 + 2.5 + ((hSpan - 5) * t) / 4;
          const tp = polarToWorld(rTab, tDeg, 0.92);
          pushBox(bDark, 1.15, 0.08, 1.15, tp.x, tp.y, tp.z, -tDeg * DEG);
          const leg = polarToWorld(rTab, tDeg, 0.55);
          pushBox(bDark, 0.22, 0.72, 0.22, leg.x, leg.y, leg.z, -tDeg * DEG);
        }
      }

      // H Hospitality Lounge I & II cantilevered yellow awnings & glazed lounge rear wall
      const awning = sectorSurface(ha0 + 0.6, ha1 - 0.6, rLoungeFront, 3.85, rLoungeBack - 0.6, 5.75, 20);
      bLounge.push(prep(awning));
      awning.dispose();
      const awningFascia = cylinderArc(rLoungeFront, 0.38, 3.66, ha0 + 0.6, ha1 - 0.6, 20);
      bLounge.push(prep(awningFascia));
      awningFascia.dispose();

      const loungeGlass = cylinderArc(rLoungeBack - 0.6, 4.2, 2.35, ha0 + 0.6, ha1 - 0.6, 18);
      bGlass.push(prep(loungeGlass));
      loungeGlass.dispose();
      for (let p = 0; p <= 8; p++) {
        const pDeg = ha0 + 0.8 + ((hSpan - 1.6) * p) / 8;
        const postP = polarToWorld(rLoungeFront + 0.25, pDeg, 2.05);
        pushBox(bDark, 0.14, 3.6, 0.14, postP.x, postP.y, postP.z, -pDeg * DEG);
      }
    }

    // KMK front green verge + open VIP concrete forecourt behind South sightscreen (172°–196°)
    if (id === 'KMK') {
      const verge = sectorSurface(a0 + 0.5, a1 - 0.5, 74.2, 0.08, 77.6, 0.08, 28);
      bLawn.push(prep(verge));
      verge.dispose();
      const eastApron = sectorSurface(a0 + 0.4, gLower.endDeg, 77.6, 0.14, lowerSlab.rIn + 0.1, 0.14, 16);
      bDeck.push(prep(eastApron));
      eastApron.dispose();
      const pavilionForecourt = sectorSurface(gLower.endDeg, a1 - 0.4, 77.6, 0.14, gBox.r0 + 3.8, 0.14, 18);
      bDeck.push(prep(pavilionForecourt));
      pavilionForecourt.dispose();
      const kmkLowWall = cylinderArc(gBox.r0 + 3.2, gBox.h0 - 0.6, (gBox.h0 - 0.3) / 2, gLower.endDeg, a1 - 0.4, 16);
      bDark.push(prep(kmkLowWall));
      kmkLowWall.dispose();
    }

    // G North Sightscreen flat pale-concrete apron (346°–374°) cleanly filling ahead of the G Level 1 deck
    if (id === 'G') {
      const gPlaza = sectorSurface(a0 + 0.3, a1 - 0.3, 75.5, 0.2, lowerSlab.rIn + 0.15, 0.2, 20);
      bDeck.push(prep(gPlaza));
      gPlaza.dispose();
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
      const eaveY = 14.3;
      const rEnd = 96.2;
      const endY = 16.4;
      const roofY = (r: number) => eaveY + ((r - rEave) / (rEnd - rEave)) * (endY - eaveY);
      add(bFascia, sectorSurface(g.startDeg, g.endDeg, rEave, eaveY, rEnd, endY, 14));
      add(bFascia, arc(rEave, eaveY - 0.2, eaveY, g.startDeg, g.endDeg));
      add(bGlass, arc(floor.rOut, floor.yOut, roofY(floor.rOut), g.startDeg, g.endDeg));

      // Media: an enclosed, glazed room that comes right to the front
      const rMedia = floor.rIn + 0.4;
      const sillY = floor.yIn + 0.8;
      const headY = 13.1;
      add(bConcrete, arc(rMedia, floor.yIn, sillY, media, g.startDeg));
      add(bDark, arc(rMedia, sillY, headY, media, g.startDeg));
      add(bFascia, arc(rMedia - 0.05, headY, headY + 0.2, media, g.startDeg));
      add(bFascia, sectorSurface(media, g.startDeg, rMedia, headY + 0.2, rEnd, endY, 8));
      for (let k = 1; k < 6; k++) {
        const deg = media + ((g.startDeg - media) * k) / 6;
        const p = polarToWorld(rMedia - 0.06, deg, (sillY + headY) / 2);
        pushBox(bSilver, 0.08, headY - sillY, 0.08, p.x, p.y, p.z, -deg * DEG);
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

    // Lower front lip wall (skipped on flat G plaza, H Lawn, and MCC Lawn; framed to KMK-lower arc on KMK)
    if (id !== 'G' && id !== 'MCC' && id !== 'H') {
      const fwStart = id === 'KMK' ? gLower.startDeg : a0;
      const fwEnd = id === 'KMK' ? gLower.endDeg : a1;
      const fw = cylinderArc(
        lowerSlab.rIn,
        Math.max(0.6, lowerSlab.yIn + 0.1),
        lowerSlab.yIn / 2,
        fwStart,
        fwEnd,
        Math.max(16, Math.round(fwEnd - fwStart)),
      );
      bConcrete.push(prep(fw));
      fw.dispose();
    }

    // Radial aisle steps + silver tubular handrails (Lower — skip flat G plaza, H Lawn & MCC Lawn)
    const lowerSec = stadium.sectionById.get(`${id}-lower`)!;
    if (id !== 'G' && id !== 'MCC' && id !== 'H') {
      const aisleStart = id === 'KMK' ? gLower.startDeg : a0;
      const aisleEnd = id === 'KMK' ? gLower.endDeg : a1;
      for (const deg of aisleAnglesDeg(aisleStart, aisleEnd, lowerSec.id, lowerSec.blocks)) {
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
    const uAisles = aisleAnglesDeg(a0, a1, upperSec.id, upperSec.blocks);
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
    const rLip = enclosed ? gBox.r0 + 0.5 : rGlass - 0.35;
    const lipY = Math.min(boxTopY - 0.15, sightLimit(rLip) - 0.1);

    // Close open concourse deck behind short lower bowls (e.g. G sightscreen plaza, H lounge, KMK/MCC setbacks)
    if (lowerSlab.rOut < rBack + 0.2) {
      const cdStart = id === 'KMK' ? gLower.startDeg : a0 + 0.2;
      const cdEnd = id === 'KMK' ? gLower.endDeg : a1 - 0.2;
      const cdSegs = Math.max(16, Math.round(cdEnd - cdStart));
      const cd = sectorSurface(
        cdStart,
        cdEnd,
        lowerSlab.rOut - 0.1,
        lowerSlab.yOut,
        rBack + 0.6,
        lowerSlab.yOut,
        cdSegs,
      );
      bDeck.push(prep(cd));
      cd.dispose();

      const plazaH = soffitY - lowerSlab.yOut + 0.3;
      const cw = cylinderArc(rBack, plazaH, (lowerSlab.yOut + soffitY) / 2, cdStart, cdEnd, cdSegs);
      // G Stand's recessed sightscreen wall is painted matte charcoal-black (matches TNCA drone footage)
      (id === 'G' ? bDark : bConcrete).push(prep(cw));
      cw.dispose();

      // End cheek wall closing KMK Lower's East VIP tier where it meets the open pavilion forecourt (172°)
      if (id === 'KMK') {
        const steps = 6;
        const stepD = (lowerSlab.rOut - lowerSlab.rIn) / steps;
        for (let k = 0; k < steps; k++) {
          const rStep = lowerSlab.rIn + (k + 0.5) * stepD;
          const topY = lowerSlab.yIn + ((k + 0.5) / steps) * (lowerSlab.yOut - lowerSlab.yIn);
          const wp = polarToWorld(rStep, gLower.endDeg, topY / 2);
          pushBox(bConcrete, 0.45, topY, stepD, wp.x, wp.y, wp.z, -gLower.endDeg * DEG);
        }
      }
    }

    const sf = sectorSurface(
      a0 + 0.3,
      a1 - 0.3,
      rGlass - 0.9,
      soffitY,
      rBack + 0.8,
      soffitY,
      Math.max(16, Math.round(span)),
    );
    bSoffit.push(prep(sf));
    sf.dispose();

    // Below the soffit on C–K, where a raised edge would hide the boundary from the box seats.
    const sn = cylinderArc(
      rGlass - 0.9,
      0.52,
      soffitY + (enclosed ? -0.26 : 0.26),
      a0 + 0.3,
      a1 - 0.3,
      Math.max(16, Math.round(span)),
    );
    bConcrete.push(prep(sn));
    sn.dispose();

    const colCount = Math.max(4, Math.round(span / 6.5));
    const colBaseY = lowerSlab.rOut < rBack + 0.2 ? lowerSlab.yOut - 0.15 : 12.0;
    for (let k = 0; k < colCount; k++) {
      const deg = a0 + 2.2 + ((span - 4.4) * k) / (colCount - 1);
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
      a0 + 0.4,
      a1 - 0.4,
      Math.max(16, Math.round(span)),
    );
    bConcrete.push(prep(bw));
    bw.dispose();

    // End concrete piers framing the hospitality deck
    for (const edgeDeg of [a0 + 0.8, a1 - 0.8]) {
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
        a0 + 0.9,
        a1 - 0.9,
        Math.max(18, Math.round(span)),
      );
      bGlass.push(prep(gw));
      gw.dispose();

      const mullions = Math.max(10, Math.round(span / 2.2));
      for (let m = 0; m <= mullions; m++) {
        const deg = a0 + 0.9 + ((span - 1.8) * m) / mullions;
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
        a0 + 0.9,
        a1 - 0.9,
        Math.max(18, Math.round(span)),
      );
      bGlass.push(prep(balustrade));
      balustrade.dispose();
      const rail = cylinderArc(
        rRail,
        0.045,
        soffitY + railH + 0.02,
        a0 + 0.9,
        a1 - 0.9,
        Math.max(18, Math.round(span)),
      );
      bSilver.push(prep(rail));
      rail.dispose();

      // Configurable per-match LED/fascia banner along the C–K hospitality soffit nose (kept below soffitY)
      if (standBannerMat) {
        const bMesh = new THREE.Mesh(
          cylinderArc(rGlass - 0.94, 0.95, soffitY - 0.48, a0 + 0.5, a1 - 0.5, Math.max(16, Math.round(span))),
          standBannerMat,
        );
        scene.add(bMesh);
        geos.push(bMesh.geometry);
      }
    } else if (id === 'KMK') {
      // KMK open 2-level pavilion balconies with mid slab, glass balustrades & silver rails
      const midY = Math.min((soffitY + boxTopY) / 2, sightLimit(rGlass - 0.6) - 1.0);
      const midSlab = sectorSurface(
        a0 + 0.4,
        a1 - 0.4,
        rGlass - 0.6,
        midY,
        rBack,
        midY,
        Math.max(16, Math.round(span)),
      );
      bSoffit.push(prep(midSlab));
      midSlab.dispose();

      const midNose = cylinderArc(rGlass - 0.6, 0.42, midY + 0.21, a0 + 0.4, a1 - 0.4, Math.max(16, Math.round(span)));
      bFascia.push(prep(midNose));
      midNose.dispose();

      for (const balY of [soffitY + 0.5, midY + 0.42]) {
        const height = Math.max(0.3, Math.min(1.0, sightLimit(rGlass - 0.45) - balY - 0.05));
        const balGlass = cylinderArc(
          rGlass - 0.45,
          height,
          balY + height / 2,
          a0 + 0.8,
          a1 - 0.8,
          Math.max(16, Math.round(span)),
        );
        bGlass.push(prep(balGlass));
        balGlass.dispose();
        const balRail = cylinderArc(
          rGlass - 0.45,
          0.045,
          balY + height + 0.02,
          a0 + 0.8,
          a1 - 0.8,
          Math.max(16, Math.round(span)),
        );
        bSilver.push(prep(balRail));
        balRail.dispose();
      }

      // Configurable per-match banners on KMK (middle balcony + East VIP podium + West pavilion mezzanine)
      if (kmkBannerMat && lowerBannerMat) {
        const midBan = new THREE.Mesh(
          cylinderArc(rGlass - 0.64, 0.92, midY - 0.06, a0 + 0.5, a1 - 0.5, Math.max(20, Math.round(span))),
          kmkBannerMat,
        );
        const lowBan = new THREE.Mesh(
          cylinderArc(lowerSlab.rIn - 0.05, 0.82, lowerSlab.yIn - 0.44, gLower.startDeg + 0.5, gLower.endDeg - 0.5, 16),
          lowerBannerMat,
        );
        const forecourtBan = new THREE.Mesh(
          cylinderArc(gBox.r0 + 3.15, 0.9, 5.2, gLower.endDeg + 0.5, a1 - 0.5, 16),
          lowerBannerMat,
        );
        scene.add(midBan, lowBan, forecourtBan);
        geos.push(midBan.geometry, lowBan.geometry, forecourtBan.geometry);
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
        const bridgeBan = new THREE.Mesh(cylinderArc(93.55, 0.85, 16.5, 195.4, 198.6, 4), lowerBannerMat);
        scene.add(mccBan, bridgeBan);
        geos.push(mccBan.geometry, bridgeBan.geometry);
      }
    }

    // Sloped roof from the hospitality lip up to the upper deck, with a slim kerb at each edge
    const arcSegments = Math.max(16, Math.round(span));
    const roof = sectorSurface(a0 + 0.4, a1 - 0.4, rLip, lipY, upperSlab.rIn, upperSlab.yIn - 0.02, arcSegments);
    bDark.push(prep(roof));
    roof.dispose();
    for (const [r, top] of [
      [rLip, lipY],
      [upperSlab.rIn, upperSlab.yIn],
    ]) {
      const kerb = cylinderArc(r, 0.3, top - 0.15, a0 + 0.3, a1 - 0.3, arcSegments);
      bFascia.push(prep(kerb));
      kerb.dispose();
    }

    // Upper-deck safety grill: posts with a top and a middle bar, open enough to see through
    const rRailU = upperSlab.rIn + 0.05;
    const yRailU = upperSlab.yIn + 0.94;
    const topRailU = cylinderArc(rRailU, 0.048, yRailU, a0 + 0.8, a1 - 0.8, Math.max(16, Math.round(span)));
    bSilver.push(prep(topRailU));
    topRailU.dispose();
    const midRailU = cylinderArc(rRailU, 0.03, upperSlab.yIn + 0.48, a0 + 0.8, a1 - 0.8, arcSegments);
    bSilver.push(prep(midRailU));
    midRailU.dispose();

    const railPosts = Math.max(14, Math.round(span / 1.5));
    for (let k = 0; k <= railPosts; k++) {
      const deg = a0 + 0.8 + ((span - 1.6) * k) / railPosts;
      const p = polarToWorld(rRailU, deg, upperSlab.yIn);
      pushTube(bDark, new THREE.Vector3(p.x, p.y, p.z), new THREE.Vector3(p.x, yRailU, p.z), 0.024, 4);
    }

    // 3. Tensile PTFE Canopy + Arched Steel Ridge Trusses + Outrigger Y-Struts + Masts
    // `tents` = mast peak count observed in wide-angle & drone views: KMK=5 (4 bays), MCC=2, all C–K=3
    const roofBays: Record<string, number> = { KMK: 5, MCC: 2 };
    const tents = roofBays[id] ?? 3;
    const roofG = tentRoof(a0, a1, def.roofInnerRadiusM, def.roofOuterRadiusM, def.roofHeightM, tents);
    bRoofTop.push(prep(roofG));
    bRoofUnder.push(prep(roofG));
    roofG.dispose();

    for (let k = 0; k < tents; k++) {
      const f = (k + 0.5) / tents;
      const a = a0 + span * f;
      const mastBase = polarToWorld(def.roofOuterRadiusM * 0.93, a, def.roofHeightM - 4);
      const mastTopY = def.roofHeightM + 12.2;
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
        const edgeA = a0 + span * ((k + 0.5 + side) / tents);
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
        const aa = a0 + span * (f + df);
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
        const prevA = a0 + span * ((k - 0.5) / tents);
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
  geos.push(addMerged(scene, bLawn, mccLawnMat, false, true));
  geos.push(addMerged(scene, bWhiteFence, whiteFenceMat, true, true));
  geos.push(addMerged(scene, bLounge, loungeAwningMat, true, true));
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
      loungeAwningMat.color.setHex(night ? 0xb58905 : 0xeab308);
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
        loungeAwningMat,
        ...bannerMaterials,
      ].forEach((m) => m.dispose());
      bannerMaterials.forEach((m) => m.map?.dispose());
    },
  };
}
