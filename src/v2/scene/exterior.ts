import * as THREE from 'three';
import { STADIUM_GATES, STAND_DEFINITIONS, STAND_ORDER } from '../../data/chepaukData';
import { polarToWorld } from '../../engine/stadiumLayout';
import { DEG, sectorSurface } from './geometry';
import { gateSign, labelSprite, mccSignTexture, muralTexture } from './textures';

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

  // Heritage Madras Cricket Club (MCC) clubhouse (ground doors, veranda + clock gable, Level 2 window gallery)
  {
    const mcc = STAND_DEFINITIONS.MCC;
    const a0 = mcc.startDeg + 0.8;
    const a1 = mcc.endDeg - 0.8;
    const mid = (a0 + a1) / 2;
    const segs = 18;
    const span = a1 - a0;

    // Ground floor & Level 1 veranda wall texture (white render + dark-teak French doors)
    const gc = document.createElement('canvas');
    gc.width = 256;
    gc.height = 256;
    const gg = gc.getContext('2d')!;
    gg.fillStyle = '#f2efe8';
    gg.fillRect(0, 0, 256, 256);
    for (const bx of [22, 104, 186]) {
      gg.fillStyle = '#5c3317';
      gg.fillRect(bx, 34, 48, 206);
      gg.fillStyle = '#24303a';
      gg.fillRect(bx + 5, 42, 17, 190);
      gg.fillRect(bx + 26, 42, 17, 190);
    }
    gg.fillStyle = '#dfd9ce';
    gg.fillRect(0, 0, 256, 20); // entablature trim
    const groundTex = new THREE.CanvasTexture(gc);
    groundTex.colorSpace = THREE.SRGBColorSpace;
    groundTex.wrapS = THREE.RepeatWrapping;
    groundTex.repeat.set(4, 1);

    // Level 2 heritage window gallery texture (above terracotta roof, y = 10.6..14.6 m)
    const wc = document.createElement('canvas');
    wc.width = 256;
    wc.height = 128;
    const wg = wc.getContext('2d')!;
    wg.fillStyle = '#f2efe8';
    wg.fillRect(0, 0, 256, 128);
    for (const wx of [24, 108, 192]) {
      wg.fillStyle = '#5c3317';
      wg.fillRect(wx, 24, 48, 72);
      wg.fillStyle = '#2b3640';
      wg.fillRect(wx + 5, 30, 38, 60);
    }
    const winTex = new THREE.CanvasTexture(wc);
    winTex.colorSpace = THREE.SRGBColorSpace;
    winTex.wrapS = THREE.RepeatWrapping;
    winTex.repeat.set(4, 1);

    // Ground floor forward wall (r = 85.2 m, y = 0..4.6 m)
    const groundWall = new THREE.Mesh(
      new THREE.CylinderGeometry(85.2, 85.2, 4.6, segs, 1, true, Math.PI - a1 * DEG, span * DEG),
      new THREE.MeshLambertMaterial({ map: groundTex, side: THREE.DoubleSide }),
    );
    groundWall.position.y = 2.3;
    groundWall.castShadow = true;
    groundWall.receiveShadow = true;
    scene.add(groundWall);

    // Recessed Level 1 veranda back wall (r = 88.2 m, y = 4.6..8.6 m) & Level 2 gallery wall (y = 10.6..14.6 m)
    const verandaWall = new THREE.Mesh(
      new THREE.CylinderGeometry(88.2, 88.2, 4.0, segs, 1, true, Math.PI - a1 * DEG, span * DEG),
      new THREE.MeshLambertMaterial({ map: groundTex, side: THREE.DoubleSide }),
    );
    verandaWall.position.y = 6.6;
    const galleryWall = new THREE.Mesh(
      new THREE.CylinderGeometry(88.2, 88.2, 4.0, segs, 1, true, Math.PI - a1 * DEG, span * DEG),
      new THREE.MeshLambertMaterial({ map: winTex, side: THREE.DoubleSide }),
    );
    galleryWall.position.y = 12.6;
    scene.add(verandaWall, galleryWall);

    // Veranda slab, timber posts, balustrade & brass crest accents (r = 85.0..88.4 m, y = 4.6..8.3 m)
    const deck = new THREE.Mesh(
      sectorSurface(a0, a1, 84.9, 4.6, 88.4, 4.6, segs),
      new THREE.MeshLambertMaterial({ color: 0xe6e1d6, side: THREE.DoubleSide }),
    );
    scene.add(deck);
    const woodMat = new THREE.MeshLambertMaterial({ color: 0x5c3317, side: THREE.DoubleSide });
    const railMat = new THREE.MeshLambertMaterial({ color: 0x262c34, side: THREE.DoubleSide });
    const vRail = new THREE.Mesh(
      new THREE.CylinderGeometry(85.0, 85.0, 0.92, segs, 1, true, Math.PI - a1 * DEG, span * DEG),
      railMat,
    );
    vRail.position.y = 5.06;
    scene.add(vRail);
    for (let k = 0; k <= 10; k++) {
      const deg = a0 + (span * k) / 10;
      const p = polarToWorld(85.1, deg, 6.45);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.7, 0.24), woodMat);
      post.position.set(p.x, p.y, p.z);
      post.lookAt(0, p.y, 0);
      scene.add(post);
    }

    // Sloped terracotta tiled veranda roof (r = 84.1..88.8 m, y = 8.2..10.6 m) + timber eave trim
    const roof = new THREE.Mesh(
      sectorSurface(a0 - 0.3, a1 + 0.3, 84.1, 8.25, 88.8, 10.65, segs),
      new THREE.MeshLambertMaterial({ color: 0x9e3d28, side: THREE.DoubleSide }),
    );
    roof.castShadow = true;
    scene.add(roof);
    const eave = new THREE.Mesh(
      new THREE.CylinderGeometry(84.1, 84.1, 0.32, segs, 1, true, Math.PI - (a1 + 0.3) * DEG, (span + 0.6) * DEG),
      woodMat,
    );
    eave.position.y = 8.25;
    scene.add(eave);

    // Central timber pediment gable with circular cream/gold heritage clock (211°)
    const gableGeo = new THREE.BufferGeometry();
    gableGeo.setAttribute('position', new THREE.Float32BufferAttribute([-3.6, 0, 0, 3.6, 0, 0, 0, 2.2, 0], 3));
    gableGeo.computeVertexNormals();
    const gp = polarToWorld(83.95, mid, 8.35);
    const gable = new THREE.Mesh(gableGeo, woodMat);
    gable.position.set(gp.x, gp.y, gp.z);
    gable.lookAt(0, gp.y, 0);
    scene.add(gable);

    const cp = polarToWorld(83.85, mid, 9.25);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
    clock.position.set(cp.x, cp.y, cp.z);
    clock.lookAt(0, cp.y, 0);
    scene.add(clock);

    // "MADRAS CRICKET CLUB" entablature signboard at y = 4.3 m
    const sp = polarToWorld(84.95, mid, 4.35);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 0.95),
      new THREE.MeshBasicMaterial({ map: mccSignTexture() }),
    );
    sign.position.set(sp.x, sp.y, sp.z);
    sign.lookAt(0, sp.y, 0);
    scene.add(sign);

    // Side red-brick club annex & enclosed skybridge linking KMK (196°) and MCC (198°)
    const ap = polarToWorld(93.0, 195.8, 2.3);
    const annex = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 4.6, 7.5),
      new THREE.MeshLambertMaterial({ color: 0x8c3c2d }),
    );
    annex.position.set(ap.x, ap.y, ap.z);
    annex.lookAt(0, ap.y, 0);
    annex.castShadow = true;
    scene.add(annex);

    const bp = polarToWorld(95.2, 197, 16.5);
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 2.4, 3.2),
      new THREE.MeshLambertMaterial({ color: 0xd9d4ca }),
    );
    bridge.position.set(bp.x, bp.y, bp.z);
    bridge.lookAt(0, bp.y, 0);
    bridge.castShadow = true;
    scene.add(bridge);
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
