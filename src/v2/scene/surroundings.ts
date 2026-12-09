import * as THREE from 'three';
import { polarToWorld } from '../../engine/stadiumLayout';

/** Neighbouring sports grounds, placed after a published site plan of the venue: not surveyed. */
const TENNIS = { x: 30, z: 182, w: 66, d: 38 }; // courts south of Anna Pavilion
const MAC_B = { x: -98, z: -136, w: 64, d: 44 }; // practice ground to the north-west

/**
 * Surroundings calibrated against Google Maps/Earth & 4K drone footage:
 * - Nearly straight N-S MRTS elevated viaduct + Buckingham Canal along the East side (x ~ 188 m)
 * - Chepauk MRTS barrel-vault station at ESE/SE beside C & D stands
 * - Marina Beach & Bay of Bengal further East along the straight N-S coastline
 * - NE swimming pool behind MAC F Stand, Wallajah Rd on the North, dense Triplicane streets on the West
 */
export function buildSurroundings(scene: THREE.Scene): { seaMat: THREE.MeshLambertMaterial } {
  const rand = (() => {
    let a = 1234567;
    return () => {
      a = (a * 1664525 + 1013904223) >>> 0;
      return a / 4294967296;
    };
  })();

  // MRTS centreline x(z): runs nearly straight N-S at x ~ 188 m, curving gently WNW north of Wallajah Rd
  const trackX = (z: number) => (z < -120 ? 188 - Math.pow((-120 - z) / 260, 1.5) * 48 : 188);
  const TRACK_Z0 = -360;
  const TRACK_Z1 = 360;
  const SAND_X = 520;
  const SEA_X = 605;
  const inTrack = (x: number, z: number) => Math.abs(x - trackX(z)) < 26 && z > TRACK_Z0 && z < TRACK_Z1;
  const inPool = (x: number, z: number) => Math.hypot(x - 94, z + 148) < 28;
  const inSports = (x: number, z: number) =>
    [TENNIS, MAC_B].some((a) => Math.abs(x - a.x) < a.w / 2 + 10 && Math.abs(z - a.z) < a.d / 2 + 10);

  // Marina Beach & Bay of Bengal along the N-S eastern coastline
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(SEA_X - SAND_X, 1600),
    new THREE.MeshLambertMaterial({ color: 0xd9c08c }),
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set((SAND_X + SEA_X) / 2, -0.3, 0);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 1600), new THREE.MeshLambertMaterial({ color: 0x1f6a95 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(SEA_X + 300, -0.3, 0);
  scene.add(sand, sea);

  // Blue swimming pool just NE of MAC F Stand (visible in Google Maps & Earth)
  {
    const poolApron = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 34),
      new THREE.MeshLambertMaterial({ color: 0xc8c3b8 }),
    );
    poolApron.rotation.x = -Math.PI / 2;
    poolApron.rotation.y = 0.42;
    poolApron.position.set(94, 0.05, -148);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(16, 26), new THREE.MeshLambertMaterial({ color: 0x38bdf8 }));
    water.rotation.x = -Math.PI / 2;
    water.rotation.y = 0.42;
    water.position.set(94, 0.09, -148);
    scene.add(poolApron, water);
  }

  // Straight/curved N-S MRTS viaduct, Buckingham Canal, Chepauk Station barrel vault & 3-car train
  {
    const concrete = new THREE.MeshLambertMaterial({ color: 0xb9bcb8, side: THREE.DoubleSide });
    const ballastMat = new THREE.MeshLambertMaterial({ color: 0x55585d, side: THREE.DoubleSide });
    const canalMat = new THREE.MeshLambertMaterial({ color: 0x35595a, side: THREE.DoubleSide });
    const segs = 60;

    const ribbon = (x0: (z: number) => number, y0: number, x1: (z: number) => number, y1: number) => {
      const pos: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const z = TRACK_Z0 + ((TRACK_Z1 - TRACK_Z0) * i) / segs;
        pos.push(x0(z), y0, z, x1(z), y1, z);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };

    scene.add(
      new THREE.Mesh(
        ribbon(
          (z) => trackX(z) + 7.5,
          0.08,
          (z) => trackX(z) + 18.5,
          0.08,
        ),
        canalMat,
      ),
    );
    scene.add(
      new THREE.Mesh(
        ribbon(
          (z) => trackX(z) - 4.5,
          8.6,
          (z) => trackX(z) + 4.5,
          8.6,
        ),
        concrete,
      ),
    );
    scene.add(
      new THREE.Mesh(
        ribbon(
          (z) => trackX(z) - 3.8,
          10.0,
          (z) => trackX(z) + 3.8,
          10.0,
        ),
        ballastMat,
      ),
    );
    for (const dx of [-4.5, 4.5]) {
      const w = new THREE.Mesh(
        ribbon(
          (z) => trackX(z) + dx,
          8.4,
          (z) => trackX(z) + dx,
          10.0,
        ),
        concrete,
      );
      w.castShadow = true;
      scene.add(w);
    }

    const rails: number[] = [];
    for (const dx of [-2.2, -0.8, 0.8, 2.2]) {
      for (let i = 0; i < segs; i++) {
        const z0 = TRACK_Z0 + ((TRACK_Z1 - TRACK_Z0) * i) / segs;
        const z1 = TRACK_Z0 + ((TRACK_Z1 - TRACK_Z0) * (i + 1)) / segs;
        rails.push(trackX(z0) + dx, 10.2, z0, trackX(z1) + dx, 10.2, z1);
      }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rails, 3));
    scene.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9aa0a8 })));

    const pillarCount = 42;
    const pillars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.9, 1.1, 8.6, 8), concrete, pillarCount);
    const pm = new THREE.Matrix4();
    for (let i = 0; i < pillarCount; i++) {
      const z = TRACK_Z0 + ((TRACK_Z1 - TRACK_Z0) * i) / (pillarCount - 1);
      pillars.setMatrixAt(i, pm.makeTranslation(trackX(z), 4.3, z));
    }
    pillars.castShadow = true;
    scene.add(pillars);

    // Chepauk MRTS Station: long silver barrel vault at ESE/SE beside C & D stands
    const station = new THREE.Group();
    station.position.set(174, 0, 76);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(17.6, 10, 96),
      new THREE.MeshLambertMaterial({ color: 0xcfd1cc }),
    );
    base.position.y = 5;
    const vault = new THREE.Mesh(
      new THREE.CylinderGeometry(9, 9, 98, 20, 1, true),
      new THREE.MeshLambertMaterial({ color: 0xc4c9ce, emissive: 0x3a3d40, side: THREE.DoubleSide }),
    );
    vault.rotation.x = Math.PI / 2;
    vault.position.y = 10;
    station.add(base, vault);
    station.traverse((o) => (o.castShadow = true));
    scene.add(station);

    // 3-car MRTS train on the viaduct north of the station
    for (let k = 0; k < 3; k++) {
      const z = -20 - k * 16.5;
      const car = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 3.4, 15),
        new THREE.MeshLambertMaterial({ color: k === 1 ? 0x2a5aa8 : 0xe4e8ec }),
      );
      car.position.set(trackX(z) - 1.5, 13, z);
      car.castShadow = true;
      scene.add(car);
    }
  }

  // Tennis courts and the MAC B ground
  {
    const flat = (area: typeof TENNIS, width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      draw(c.getContext('2d')!);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(area.w, area.d), new THREE.MeshLambertMaterial({ map: tex }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(area.x, 0.07, area.z);
      mesh.receiveShadow = true;
      scene.add(mesh);
    };
    flat(TENNIS, 528, 304, (g) => {
      g.fillStyle = '#6f8f5f';
      g.fillRect(0, 0, 528, 304);
      g.strokeStyle = '#f4f4ee';
      g.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const x = 20 + i * 126;
        g.fillStyle = '#b8603f'; // clay
        g.fillRect(x, 24, 108, 256);
        g.strokeRect(x + 8, 52, 92, 200);
        g.strokeRect(x + 20, 52, 68, 200);
        g.strokeRect(x + 20, 98, 68, 108);
        g.beginPath();
        g.moveTo(x + 54, 98);
        g.lineTo(x + 54, 206);
        g.moveTo(x, 152);
        g.lineTo(x + 108, 152);
        g.stroke();
      }
    });
    flat(MAC_B, 512, 352, (g) => {
      g.fillStyle = '#8d8a64';
      g.fillRect(0, 0, 512, 352);
      g.fillStyle = '#5a8a3a';
      g.beginPath();
      g.ellipse(256, 176, 244, 164, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#f4f4ee';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(256, 176, 222, 148, 0, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#c3a878'; // pitches
      for (let i = -1; i <= 1; i++) g.fillRect(246 + i * 30, 104, 20, 144);
    });
  }

  // Wallajah Road along the north side (gates 8-11 open onto it)
  {
    const rc = document.createElement('canvas');
    rc.width = 256;
    rc.height = 64;
    const rx = rc.getContext('2d')!;
    rx.fillStyle = '#b9ad94'; // dusty shoulder
    rx.fillRect(0, 0, 256, 64);
    rx.fillStyle = '#6d7075'; // asphalt, lighter than the rail ballast so it doesn't read as a track
    rx.fillRect(0, 8, 256, 48);
    rx.fillStyle = '#e9e7de'; // solid edge lines
    rx.fillRect(0, 11, 256, 2);
    rx.fillRect(0, 51, 256, 2);
    rx.fillStyle = '#e6c548'; // dashed centre line
    for (let i = 0; i < 4; i++) rx.fillRect(i * 64 + 8, 30, 30, 4);
    const roadTex = new THREE.CanvasTexture(rc);
    roadTex.colorSpace = THREE.SRGBColorSpace;
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.repeat.set(14, 1);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(700, 18), new THREE.MeshLambertMaterial({ map: roadTex }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(-70, 0.06, -172);
    road.receiveShadow = true;
    scene.add(road);
  }

  // Red-brick Madras University / Presidency heritage campus blocks east of the canal
  {
    const brickMat = new THREE.MeshLambertMaterial({ color: 0x9b453b });
    for (const [x, z, w, d, h] of [
      [275, -185, 58, 34, 14],
      [340, 115, 42, 68, 13],
    ] as const) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
      b.position.set(x, h / 2 - 0.3, z);
      b.castShadow = true;
      scene.add(b);
    }
  }

  // Low-rise city blocks: dense Triplicane on the West (close to Bells Rd) + Chennai fabric inland of the beach
  const palette = [
    '#d8c8a6',
    '#c8d4c0',
    '#e0b8a0',
    '#b6c6d8',
    '#e6dbc0',
    '#d3a39e',
    '#9ec3be',
    '#cfc7bd',
    '#e7e1d6',
    '#b9937c',
  ];
  const N = 1700;
  const city = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    N,
  );
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  let n = 0;
  while (n < N) {
    const deg = rand() * 360;
    const minRad = deg > 215 && deg < 325 ? 148 : 185;
    const rad = minRad + Math.pow(rand(), 0.8) * 440;
    const p = polarToWorld(rad, deg, 0);
    if (p.x > SAND_X - 18) continue;
    if (inTrack(p.x, p.z) || inPool(p.x, p.z)) continue;
    if (Math.abs(p.z + 172) < 12 && p.x > -420 && p.x < 280) continue; // Wallajah Road
    if (inSports(p.x, p.z)) continue;
    const w = 8 + rand() * 18;
    const d = 8 + rand() * 18;
    const h = 5 + rand() * (rad > 330 ? 34 : 15);
    m4.makeScale(w, h, d).setPosition(p.x, h / 2 - 0.3, p.z);
    city.setMatrixAt(n, m4);
    city.setColorAt(n, col.set(palette[Math.floor(rand() * palette.length)]).multiplyScalar(0.8 + rand() * 0.25));
    n++;
  }
  scene.add(city);

  // Trees: dense green belt around the East/South campus and close to the stadium
  const T = 1300;
  const trees = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    T,
  );
  const greens = ['#2f6a2e', '#3d7a34', '#285a2c', '#4a8238', '#1f5128'];
  let t = 0;
  while (t < T) {
    const deg = rand() * 360;
    const rad = 148 + Math.pow(rand(), 1.5) * 320;
    const p = polarToWorld(rad, deg, 0);
    if (deg > 154 && deg < 184 && rad < 195) continue; // open forecourt in front of Anna Pavilion
    if (p.x > SAND_X - 12) continue;
    if (inTrack(p.x, p.z) || inPool(p.x, p.z) || inSports(p.x, p.z)) continue;
    if (Math.abs(p.z + 172) < 12 && p.x > -420 && p.x < 280) continue;
    const sz = 3.5 + rand() * 4.5;
    m4.makeScale(sz, sz * 1.1, sz).setPosition(p.x, sz * 0.9, p.z);
    trees.setMatrixAt(t, m4);
    trees.setColorAt(t, col.set(greens[Math.floor(rand() * greens.length)]).multiplyScalar(0.85 + rand() * 0.3));
    t++;
  }
  scene.add(trees);

  return { seaMat: sea.material as THREE.MeshLambertMaterial };
}
