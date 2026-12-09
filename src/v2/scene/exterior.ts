import * as THREE from 'three';
import { STADIUM_GATES, STAND_DEFINITIONS, STAND_ORDER } from '../../data/chepaukData';
import { polarToWorld } from '../../engine/stadiumLayout';
import { DEG, sectorSurface } from './geometry';
import { gateSign, labelSprite, mccSignTexture, muralTexture } from './textures';

/** Anna Pavilion, the South block behind the KMK Stand (rebuilt 2023): start deg, end deg, radius. */
const PAVILION_BLOCKS: readonly (readonly [number, number, number])[] = [[143, 195, 126]];

/** The outer wall of each stand and the mural tower. Returns the walls so their windows can glow at night. */
export function buildFacades(scene: THREE.Scene): THREE.Mesh[] {
  const facades: THREE.Mesh[] = [];
  const fc = document.createElement('canvas');
  fc.width = 512;
  fc.height = 256;
  const fx = fc.getContext('2d')!;
  fx.fillStyle = '#d9dcd6'; // pale concrete
  fx.fillRect(0, 0, 512, 256);
  fx.fillStyle = '#8d9166'; // olive base storey
  fx.fillRect(0, 168, 512, 88);
  for (let f = 0; f < 3; f++) {
    // glass band per floor
    fx.fillStyle = '#34414f';
    fx.fillRect(0, 14 + f * 52, 512, 30);
    fx.fillStyle = 'rgba(255,255,255,0.22)';
    fx.fillRect(0, 14 + f * 52, 512, 4);
  }
  fx.fillStyle = '#c4c8c0';
  for (let i = 0; i < 32; i++) fx.fillRect(i * 16 + 6, 0, 3, 168); // mullions
  fx.fillStyle = 'rgba(40,46,30,0.35)';
  for (let i = 0; i < 16; i++) fx.fillRect(i * 32 + 4, 176, 22, 70); // dark arches in the olive storey
  const facadeTex = new THREE.CanvasTexture(fc);
  facadeTex.colorSpace = THREE.SRGBColorSpace;
  facadeTex.wrapS = THREE.RepeatWrapping;
  facadeTex.repeat.set(8, 1);
  // Exterior stadium drum per stand kept cleanly outside upper seats and below canopy eaves so white PTFE roofs never get buried.
  const block = { r: 110, h: 16.5 };
  const shape: Record<string, { r: number; h: number }> = {
    G: block,
    F: block,
    E: block,
    D: block,
    C: block,
    MCC: { r: 117, h: 28 },
    K: block,
    J: block,
    I: block,
    H: block,
  };
  const whiteTex = (() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#e9e9e4';
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#2f3942';
    for (let f = 0; f < 4; f++) for (let i = 0; i < 24; i++) g.fillRect(i * 21.3 + 4, 30 + f * 56, 15, 24);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    return t;
  })();
  // night: only the glass storeys glow warm (concourse lights), as in the lit miniature, not the whole wall
  const fe = document.createElement('canvas');
  fe.width = 512;
  fe.height = 256;
  const fey = fe.getContext('2d')!;
  fey.fillStyle = '#000';
  fey.fillRect(0, 0, 512, 256);
  fey.fillStyle = '#ffb347';
  for (let f = 0; f < 3; f++) fey.fillRect(0, 14 + f * 52, 512, 30);
  fey.fillStyle = '#000';
  for (let i = 0; i < 32; i++) fey.fillRect(i * 16 + 6, 0, 3, 168);
  fey.fillStyle = '#ff9a3c';
  for (let i = 0; i < 16; i += 2) fey.fillRect(i * 32 + 4, 190, 22, 50);
  const facadeGlow = new THREE.CanvasTexture(fe);
  facadeGlow.colorSpace = THREE.SRGBColorSpace;
  facadeGlow.wrapS = THREE.RepeatWrapping;
  const coreTexture = facadeTex.clone();
  coreTexture.repeat.set(1, 1);
  coreTexture.needsUpdate = true;
  for (const id of STAND_ORDER) {
    const sh = shape[id];
    if (!sh) continue;
    const def = STAND_DEFINITIONS[id];
    const upperStart = def.tiers.upper.startDeg ?? def.startDeg;
    const upperEnd = def.tiers.upper.endDeg ?? def.endDeg;
    let end = upperEnd;
    if (end < upperStart) end += 360;
    const gap = id === 'KMK' ? 1 : id === 'MCC' ? 2.4 : 0.4;
    const a0 = upperStart + gap;
    const a1 = end - gap;
    const pavilion = id === 'KMK' || id === 'MCC';
    const facadeTexture = (pavilion ? facadeTex : whiteTex).clone();
    facadeTexture.repeat.set(Math.max(1, ((a1 - a0) * DEG * sh.r) / 18), 1);
    facadeTexture.needsUpdate = true;
    const glowTexture = facadeGlow.clone();
    glowTexture.repeat.copy(facadeTexture.repeat);
    glowTexture.needsUpdate = true;
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(
        sh.r,
        sh.r,
        sh.h,
        Math.max(3, Math.round((a1 - a0) / 6)),
        1,
        true,
        Math.PI - a1 * DEG,
        (a1 - a0) * DEG,
      ),
      new THREE.MeshLambertMaterial({
        map: facadeTexture,
        emissiveMap: glowTexture,
        emissive: 0x000000,
        side: THREE.FrontSide,
      }),
    );
    face.position.y = sh.h / 2;
    face.castShadow = true;
    scene.add(face);
    facades.push(face);
    if (id !== 'KMK' && id !== 'MCC') {
      const spec = def.tiers.upper;
      const rIn = spec.startRadiusM;
      const deckY = (r: number) => spec.startHeightM + ((r - rIn) / spec.rowDepthM) * spec.rowRiseM - 0.4;
      const steel = new THREE.MeshLambertMaterial({ color: 0xeef0ee });
      const strut = (from: THREE.Vector3, to: THREE.Vector3) => {
        const dir = to.clone().sub(from);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, dir.length(), 6), steel);
        m.position.copy(from).addScaledVector(dir, 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        scene.add(m);
      };
      const at = (r: number, deg: number, y: number) => {
        const p = polarToWorld(r, deg, y);
        return new THREE.Vector3(p.x, p.y, p.z);
      };
      const step = (a1 - a0) / 4;
      for (let k = 0; k <= 4; k++) {
        const deg = a0 + 0.8 + ((a1 - a0 - 1.6) * k) / 4;
        const foot = at(sh.r - 0.4, deg, sh.h);
        strut(foot, at(sh.r - 0.4, deg, deckY(sh.r)));
        for (const side of [-0.4, 0.4]) {
          const d = deg + side * step;
          if (d > a0 && d < a1) strut(foot, at(sh.r + 3, d, deckY(sh.r + 3)));
        }
      }
    }
    // C–F and I–K are separated by open wind gaps, so no stair cores stand in them
    for (const deg of ['C', 'D', 'E', 'F', 'I', 'J', 'K'].includes(id) ? [] : [a0, a1]) {
      const coreH = sh.h + 1;
      const p = polarToWorld(sh.r + 3.5, deg, coreH / 2);
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(7.5, coreH, 7.5),
        new THREE.MeshLambertMaterial({ map: coreTexture }),
      );
      core.position.set(p.x, p.y, p.z);
      core.lookAt(0, p.y, 0);
      core.castShadow = true;
      scene.add(core);
    }
  }

  // landmark: mural stair tower in the gap between E and D (the C-D-E AC-box entrance), kept clear of adjacent canopies
  {
    const mural = muralTexture();
    const concrete = new THREE.MeshLambertMaterial({ color: 0xd9d4ca });
    const face = new THREE.MeshLambertMaterial({ map: mural });
    const H = 30;
    const p = polarToWorld(127.5, 76, H / 2);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(10, H, 8), [concrete, concrete, concrete, concrete, face, face]);
    tower.position.set(p.x, p.y, p.z);
    tower.lookAt(0, p.y, 0);
    tower.castShadow = true;
    scene.add(tower);
  }

  // SE corner Gate 3 concourse wall & service-tunnel portal closing the C-to-KMK corner behind FL-SE
  {
    const concourse = new THREE.Mesh(
      new THREE.CylinderGeometry(114, 114, 15, 10, 1, true, Math.PI - 143 * DEG, 10 * DEG),
      new THREE.MeshLambertMaterial({ color: 0xcfd2cc, side: THREE.DoubleSide }),
    );
    concourse.position.y = 7.5;
    concourse.castShadow = true;
    scene.add(concourse);
    const portal = polarToWorld(113.4, 138, 3.8);
    const portalMesh = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 7.6, 1.2),
      new THREE.MeshLambertMaterial({ color: 0x1b2128 }),
    );
    portalMesh.position.set(portal.x, portal.y, portal.z);
    portalMesh.lookAt(0, portal.y, 0);
    scene.add(portalMesh);
  }

  // Madras Cricket Club clubhouse, from drone footage: terracotta and glass ground floor between white piers,
  // green veranda under a tiled roof with a clock gable, then a storey of wide windows below the Level 3 balcony
  {
    const mcc = STAND_DEFINITIONS.MCC;
    const a0 = mcc.startDeg + 0.8;
    const a1 = mcc.endDeg - 0.8;
    const mid = (a0 + a1) / 2;
    const segs = 24;
    const span = a1 - a0;
    const bays = 9;

    const paint = (draw: (g: CanvasRenderingContext2D) => void, repeat: number) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d')!;
      g.fillStyle = '#f5f3ec';
      g.fillRect(0, 0, 256, 256);
      draw(g);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.repeat.set(repeat, 1);
      t.anisotropy = 8;
      return t;
    };
    // a little self-light keeps the white render white on the shaded side
    const lit = (map: THREE.Texture) =>
      new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0x4a4a4a, side: THREE.DoubleSide });
    const flat = (color: number) =>
      new THREE.MeshLambertMaterial({
        color,
        emissive: new THREE.Color(color).multiplyScalar(0.25),
        side: THREE.DoubleSide,
      });

    const wall = (r: number, y0: number, y1: number, mat: THREE.Material, from = a0, to = a1) => {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, y1 - y0, segs, 1, true, Math.PI - to * DEG, (to - from) * DEG),
        mat,
      );
      m.position.y = (y0 + y1) / 2;
      m.receiveShadow = true;
      scene.add(m);
    };
    const slab = (rIn: number, yIn: number, rOut: number, yOut: number, mat: THREE.Material, pad = 0) => {
      const m = new THREE.Mesh(sectorSurface(a0 - pad, a1 + pad, rIn, yIn, rOut, yOut, segs), mat);
      m.castShadow = true;
      scene.add(m);
    };
    const box = (w: number, h: number, d: number, r: number, deg: number, y: number, mat: THREE.Material) => {
      const p = polarToWorld(r, deg, y);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(p.x, p.y, p.z);
      m.lookAt(0, p.y, 0);
      scene.add(m);
    };

    const white = flat(0xf2f0e9);
    const green = flat(0x1f5a44);
    const terracotta = flat(0xb8543a);

    const ground = paint((g) => {
      g.fillStyle = '#b4695a';
      g.fillRect(30, 40, 196, 216);
      g.fillStyle = '#2f3a40';
      g.fillRect(56, 72, 144, 184);
      g.fillStyle = '#d9d4c8';
      for (const x of [56, 104, 152, 196]) g.fillRect(x, 72, 5, 184);
      g.fillRect(56, 112, 144, 5);
    }, bays);
    const verandaBack = paint((g) => {
      g.fillStyle = '#d8d2c4';
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#26313a';
      g.fillRect(40, 60, 176, 196);
      g.fillStyle = '#d8d2c4';
      g.fillRect(124, 60, 8, 196);
    }, bays);
    const windows = paint((g) => {
      g.fillStyle = '#222c36';
      g.fillRect(18, 50, 220, 160);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(92, 50, 5, 160);
      g.fillRect(160, 50, 5, 160);
    }, 5);

    // Ground floor and the white name band above it
    wall(85.2, 0, 4.5, lit(ground));
    slab(84.8, 4.5, 88.4, 4.5, white);
    wall(84.8, 4.5, 5.6, white);
    const sp = polarToWorld(84.7, mid, 5.05);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(17, 1.2),
      new THREE.MeshBasicMaterial({ map: mccSignTexture() }),
    );
    sign.position.set(sp.x, sp.y, sp.z);
    sign.lookAt(0, sp.y, 0);
    scene.add(sign);

    // Veranda: recessed doors, paired green posts and a green balustrade
    wall(87.6, 4.5, 8.6, lit(verandaBack));
    wall(85, 6.55, 6.7, green);
    wall(85, 5.6, 5.72, green);
    for (let k = 0; k <= bays * 6; k++) box(0.07, 0.85, 0.07, 85, a0 + (span * k) / (bays * 6), 6.1, green);
    for (let k = 0; k <= bays; k++) {
      const deg = a0 + (span * k) / bays;
      for (const side of [-0.16, 0.16]) box(0.14, 3, 0.14, 85.05, deg + side, 7.1, green);
    }

    // Tiled veranda roof with a green fascia, and the clock gable over the centre
    slab(83.9, 8.5, 88.3, 11, terracotta, 0.3);
    wall(83.9, 8.3, 8.55, green, a0 - 0.3, a1 + 0.3);
    const triangle = (halfW: number, h: number, r: number, y: number, color: number) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([-halfW, 0, 0, halfW, 0, 0, 0, h, 0], 3));
      geo.computeVertexNormals();
      const p = polarToWorld(r, mid, y);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.set(p.x, p.y, p.z);
      m.lookAt(0, p.y, 0);
      scene.add(m);
    };
    triangle(3.7, 2.45, 83.75, 8.45, 0x1f5a44);
    triangle(3.2, 2.05, 83.65, 8.55, 0xf2f0e9);
    const cp = polarToWorld(83.55, mid, 9.35);
    for (const [r, color] of [
      [0.62, 0x1f2937],
      [0.5, 0xfef9e7],
    ]) {
      const face = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color }));
      face.position.set(cp.x, cp.y, cp.z);
      face.lookAt(0, cp.y, 0);
      face.translateZ(r < 0.6 ? 0.03 : 0);
      scene.add(face);
    }

    // Window storey above the tiles, capped by the Level 3 floor
    wall(88.3, 10.4, 12.2, lit(windows));
    wall(88.1, 12.2, 12.45, white);
    slab(88.1, 12.3, 93.5, 12.3, white);

    // White end walls close the block
    for (const deg of [a0 - 0.15, a1 + 0.15]) box(0.4, 12.4, 14.4, 92.2, deg, 6.2, white);

    // Red-brick annex and the enclosed skybridge linking KMK and MCC
    box(8.5, 4.6, 7.5, 93, 195.8, 2.3, flat(0x8c3c2d));
    box(6.4, 2.4, 3.2, 95.2, 197, 13, white);
  }

  return facades;
}

/**
 * The multi-storey pavilion behind the west stands (I, J, K): a taller block than the general outer wall, with
 * a ground-floor arcade, three glass-banded floors, projecting balcony ledges, a roof deck and a stair core at each end.
 */
export function buildPavilion(scene: THREE.Scene) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#eceeea'; // white render, like the Anna Pavilion front
  g.fillRect(0, 0, 128, 256);
  for (let f = 0; f < 3; f++) {
    const y = 14 + f * 62;
    g.fillStyle = '#2a323b'; // large dark glass panes, two per bay
    g.fillRect(6, y, 54, 44);
    g.fillRect(68, y, 54, 44);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(6, y, 54, 5);
    g.fillRect(68, y, 54, 5);
    g.fillStyle = 'rgba(0,0,0,0.14)';
    g.fillRect(0, y + 50, 128, 4); // slab edge shadow
  }
  g.fillStyle = '#3b4048'; // ground-floor glazing
  g.fillRect(0, 204, 128, 52);
  g.fillStyle = '#eceeea';
  for (let i = 0; i < 4; i++) g.fillRect(i * 32 + 28, 204, 6, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  tex.anisotropy = 8;
  // Anna Pavilion front (centre block): entrance sign and door, and three yellow banners (no portraits or logos)
  {
    const sc = document.createElement('canvas');
    sc.width = 512;
    sc.height = 64;
    const sg = sc.getContext('2d')!;
    sg.fillStyle = '#eceeea';
    sg.fillRect(0, 0, 512, 64);
    sg.fillStyle = '#1d418c';
    sg.font = 'bold 40px sans-serif';
    sg.textAlign = 'center';
    sg.textBaseline = 'middle';
    sg.fillText('ANNA PAVILION', 256, 34);
    const signTex = new THREE.CanvasTexture(sc);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const bc = document.createElement('canvas');
    bc.width = 128;
    bc.height = 192;
    const bg = bc.getContext('2d')!;
    bg.fillStyle = '#f2c408';
    bg.fillRect(0, 0, 128, 192);
    bg.fillStyle = '#e0a800';
    for (let i = 0; i < 4; i++) {
      bg.beginPath();
      bg.moveTo(i * 36 - 20, 192);
      bg.lineTo(i * 36 + 10, 0);
      bg.lineTo(i * 36 + 24, 0);
      bg.lineTo(i * 36 - 6, 192);
      bg.fill();
    }
    bg.strokeStyle = '#1d418c';
    bg.lineWidth = 8;
    bg.strokeRect(4, 4, 120, 184);
    bg.fillStyle = '#1d418c';
    bg.font = 'bold 30px sans-serif';
    bg.textAlign = 'center';
    bg.fillText('CSK', 64, 100);
    const banTex = new THREE.CanvasTexture(bc);
    banTex.colorSpace = THREE.SRGBColorSpace;
    const mc = document.createElement('canvas');
    mc.width = 256;
    mc.height = 288;
    const mg = mc.getContext('2d')!;
    mg.fillStyle = '#f2c408';
    mg.fillRect(0, 0, 256, 288);
    mg.strokeStyle = '#1d418c';
    mg.lineWidth = 8;
    mg.strokeRect(4, 4, 248, 280);
    mg.fillStyle = '#1d418c';
    mg.font = 'italic 800 44px sans-serif';
    mg.textAlign = 'center';
    mg.fillText('THIS IS', 128, 150);
    mg.fillText('ANBUDEN', 128, 208);
    const midTex = new THREE.CanvasTexture(mc);
    midTex.colorSpace = THREE.SRGBColorSpace;
    midTex.anisotropy = 8;
    const place = (m: THREE.Mesh, deg: number, r: number, y: number) => {
      const p = polarToWorld(r, deg, y);
      m.position.set(p.x, p.y, p.z);
      m.lookAt(0, p.y, 0);
      m.rotateY(Math.PI); // face outward
      scene.add(m);
    };
    place(
      new THREE.Mesh(new THREE.PlaneGeometry(18, 2.4), new THREE.MeshBasicMaterial({ map: signTex })),
      169,
      129.6,
      8.6,
    );
    place(
      new THREE.Mesh(new THREE.PlaneGeometry(11, 7), new THREE.MeshLambertMaterial({ color: 0x1b2128 })),
      169,
      129.4,
      3.5,
    );
    place(
      new THREE.Mesh(new THREE.PlaneGeometry(11, 13), new THREE.MeshLambertMaterial({ map: midTex })),
      169,
      130.0,
      18,
    );
    for (const d of [-10, 10]) {
      place(
        new THREE.Mesh(new THREE.PlaneGeometry(9, 13), new THREE.MeshLambertMaterial({ map: banTex })),
        169 + d,
        130.0,
        22,
      );
    }
  }

  // Curved South pavilion block behind KMK Stand, kept outside the PTFE roof radius (r >= 122)
  for (const [START, END, R, H] of PAVILION_BLOCKS.map(([a, b, r]) => [a, b, r, 37.0] as const)) {
    const thetaStart = Math.PI - END * DEG;
    const thetaLen = (END - START) * DEG;
    const blockTex = tex.clone();
    blockTex.repeat.set(Math.max(1, (thetaLen * R) / 22), 1);
    blockTex.needsUpdate = true;
    const block = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, H, Math.max(3, Math.round((END - START) / 5)), 1, true, thetaStart, thetaLen),
      new THREE.MeshLambertMaterial({ map: blockTex, side: THREE.DoubleSide }),
    );
    block.position.y = H / 2;
    block.castShadow = true;
    block.receiveShadow = true;
    scene.add(block);

    // projecting balcony ledges, railings and exterior roof deck (outside r=122 so canopies stay unobstructed)
    const ledgeMat = new THREE.MeshLambertMaterial({ color: 0xcfd2cc, side: THREE.DoubleSide });
    const railMat = new THREE.MeshLambertMaterial({ color: 0x2a303a, side: THREE.DoubleSide });
    for (const y of [12, 23, 33]) {
      const ledge = new THREE.Mesh(sectorSurface(START, END, R - 1, y, R + 3.2, y, 48), ledgeMat);
      scene.add(ledge);
      const rail = new THREE.Mesh(
        new THREE.CylinderGeometry(R + 3.2, R + 3.2, 1.1, 24, 1, true, thetaStart, thetaLen),
        railMat,
      );
      rail.position.y = y + 0.55;
      scene.add(rail);
    }
    const deck = new THREE.Mesh(
      sectorSurface(START, END, 122, H, R + 1, H, 48),
      new THREE.MeshLambertMaterial({ color: 0xd0ccc3, side: THREE.DoubleSide }),
    );
    deck.receiveShadow = true;
    scene.add(deck);
    const parapet = new THREE.Mesh(
      new THREE.CylinderGeometry(R + 1, R + 1, 1.2, 24, 1, true, thetaStart, thetaLen),
      ledgeMat,
    );
    parapet.position.y = H + 0.6;
    scene.add(parapet);

    // stair/lift cores at each end of the exterior pavilion block
    const coreTex = tex.clone();
    coreTex.repeat.set(1, 1);
    coreTex.needsUpdate = true;
    for (const deg of [START, END]) {
      const coreH = H + 1.5;
      const p = polarToWorld(R - 1, deg, coreH / 2);
      const core = new THREE.Mesh(new THREE.BoxGeometry(9, coreH, 9), new THREE.MeshLambertMaterial({ map: coreTex }));
      core.position.set(p.x, p.y, p.z);
      core.lookAt(0, p.y, 0);
      core.castShadow = true;
      scene.add(core);
    }
  }
}

/** Stand letters and numbered entry gates, added to `labels` (hidden in seat view). */
export function buildSigns(labels: THREE.Group) {
  for (const id of STAND_ORDER) {
    const s = STAND_DEFINITIONS[id];
    const mid = (s.startDeg + s.endDeg) / 2;
    const p = polarToWorld(116, mid, 0);
    const label = labelSprite(id === 'KMK' ? 'KMK' : id);
    label.position.set(p.x, 50, p.z);
    labels.add(label);
  }
  // entry gates 1-17 (venue data), as numbered signs on the outer wall
  for (const gt of STADIUM_GATES) {
    // the pavilion blocks (K, J, I) stand further out than the gate data's radius, so signs inside them were hidden
    const block = PAVILION_BLOCKS.find(([a0, a1]) => gt.angleDeg >= a0 - 2 && gt.angleDeg <= a1 + 2);
    const p = polarToWorld(Math.max(gt.radiusM + 4, block ? block[2] + 7 : 0), gt.angleDeg, 7);
    const sign = gateSign(gt.gate);
    sign.position.set(p.x, p.y, p.z);
    labels.add(sign);
  }
}
