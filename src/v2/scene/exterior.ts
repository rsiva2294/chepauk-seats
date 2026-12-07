import * as THREE from 'three';
import { STADIUM_GATES, STAND_DEFINITIONS, STAND_ORDER } from '../../data/chepaukData';
import { polarToWorld } from '../../engine/stadiumLayout';
import { DEG, sectorSurface } from './geometry';
import { gateSign, labelSprite, muralTexture } from './textures';

/** South KMK Pavilion block (rebuilt 2023 on the former Anna Pavilion site): start deg, end deg, radius. */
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
  const shape: Record<string, { r: number; h: number }> = {
    G: { r: 120.5, h: 36.5 },
    F: { r: 121, h: 36.5 },
    E: { r: 121, h: 36.5 },
    D: { r: 121, h: 36.5 },
    C: { r: 120.5, h: 36.5 },
    MCC: { r: 117, h: 32.5 },
    K: { r: 121, h: 36.5 },
    J: { r: 121, h: 36.5 },
    I: { r: 121, h: 36.5 },
    H: { r: 120.5, h: 36.5 },
  };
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
    let end = def.endDeg;
    if (end < def.startDeg) end += 360;
    const gap = id === 'KMK' ? 1 : 3.2;
    const a0 = def.startDeg + gap;
    const a1 = end - gap;
    const facadeTexture = facadeTex.clone();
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
    for (const deg of [a0, a1]) {
      if ((id === 'E' && deg === a1) || (id === 'D' && deg === a0)) continue; // the mural tower stands here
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
    const H = 44;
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

  // MCC distinctive reddish-terracotta lower clubhouse veranda awning (visible in drone & aerial footage)
  {
    const mcc = STAND_DEFINITIONS.MCC;
    const veranda = new THREE.Mesh(
      sectorSurface(mcc.startDeg + 1, mcc.endDeg - 1, 91, 13.4, 96, 12.6, 16),
      new THREE.MeshLambertMaterial({ color: 0x8f3e32, side: THREE.DoubleSide }),
    );
    veranda.castShadow = true;
    scene.add(veranda);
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
  // Anna Pavilion front (centre block): entrance sign and door, two yellow banners (abstract, no portraits), tan canopy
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
    sg.fillText('KMK PAVILION', 256, 34);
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
      new THREE.Mesh(new THREE.PlaneGeometry(11, 9), new THREE.MeshLambertMaterial({ color: 0x1b2128 })),
      169,
      129.4,
      4.5,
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
    const p = polarToWorld(131, mid, 22);
    const label = labelSprite(id === 'KMK' ? 'KMK' : id);
    label.position.set(p.x, 36, p.z);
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
