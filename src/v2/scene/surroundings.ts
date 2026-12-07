import * as THREE from 'three';
import { polarToWorld } from '../../engine/stadiumLayout';
import { DEG, sectorSurface } from './geometry';

/**
 * What surrounds the ground in the drone footage: Marina Beach and the sea to the east, dense trees close in,
 * and low-rise Chennai streets beyond. Instanced and unlit-cheap; purely scenery.
 */
export function buildSurroundings(scene: THREE.Scene): { seaMat: THREE.MeshLambertMaterial } {
  const rand = (() => {
    let a = 1234567;
    return () => {
      a = (a * 1664525 + 1013904223) >>> 0;
      return a / 4294967296;
    };
  })();
  const SEA_FROM = 30;
  const SEA_TO = 125;
  const inSea = (deg: number) => deg > SEA_FROM - 8 && deg < SEA_TO + 8;
  // elevated suburban rail line between the stadium and the beach (clear of houses and trees)
  const TRACK_A0 = 8;
  const TRACK_A1 = 135;
  const TRACK_R = 218;
  const inTrack = (deg: number, rad: number) => deg > TRACK_A0 - 4 && deg < TRACK_A1 + 4 && rad > 178 && rad < 248;

  const sand = new THREE.Mesh(
    sectorSurface(SEA_FROM, SEA_TO, 330, -0.3, 400, -0.3, 40),
    new THREE.MeshLambertMaterial({ color: 0xd9c08c, side: THREE.DoubleSide }),
  );
  const sea = new THREE.Mesh(
    sectorSurface(SEA_FROM, SEA_TO, 400, -0.3, 1050, -0.3, 40),
    new THREE.MeshLambertMaterial({ color: 0x1f6a95, side: THREE.DoubleSide }),
  );
  scene.add(sand, sea);

  // viaduct: deck, side walls, ballast, rails, pillars, a barrel-vault station and a three-car train
  {
    const concrete = new THREE.MeshLambertMaterial({ color: 0xb9bcb8, side: THREE.DoubleSide });
    const tStart = Math.PI - TRACK_A1 * DEG;
    const tLen = (TRACK_A1 - TRACK_A0) * DEG;
    // murky canal beside the viaduct (visible in the drone footage)
    scene.add(
      new THREE.Mesh(
        sectorSurface(TRACK_A0, TRACK_A1, TRACK_R + 7, 0.08, TRACK_R + 14, 0.08, 64),
        new THREE.MeshLambertMaterial({ color: 0x35595a, side: THREE.DoubleSide }),
      ),
    );
    scene.add(new THREE.Mesh(sectorSurface(TRACK_A0, TRACK_A1, TRACK_R - 4.5, 8.6, TRACK_R + 4.5, 8.6, 64), concrete));
    scene.add(
      new THREE.Mesh(
        sectorSurface(TRACK_A0, TRACK_A1, TRACK_R - 3.8, 10, TRACK_R + 3.8, 10, 64),
        new THREE.MeshLambertMaterial({ color: 0x55585d, side: THREE.DoubleSide }),
      ),
    );
    for (const dr of [-4.5, 4.5]) {
      const wallMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(TRACK_R + dr, TRACK_R + dr, 1.6, 64, 1, true, tStart, tLen),
        concrete,
      );
      wallMesh.position.y = 9.2;
      wallMesh.castShadow = true;
      scene.add(wallMesh);
    }
    const rails: number[] = [];
    for (const dr of [-2.2, -0.8, 0.8, 2.2]) {
      for (let i = 0; i < 96; i++) {
        const a0 = (TRACK_A0 + ((TRACK_A1 - TRACK_A0) * i) / 96) * DEG;
        const a1 = (TRACK_A0 + ((TRACK_A1 - TRACK_A0) * (i + 1)) / 96) * DEG;
        const r = TRACK_R + dr;
        rails.push(r * Math.sin(a0), 10.2, -r * Math.cos(a0), r * Math.sin(a1), 10.2, -r * Math.cos(a1));
      }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rails, 3));
    scene.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9aa0a8 })));
    const pillarCount = Math.floor((TRACK_A1 - TRACK_A0) / 2.2);
    const pillars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.9, 1.1, 8.6, 8), concrete, pillarCount);
    const pm = new THREE.Matrix4();
    for (let i = 0; i < pillarCount; i++) {
      const p = polarToWorld(TRACK_R, TRACK_A0 + i * 2.2, 4.3);
      pillars.setMatrixAt(i, pm.makeTranslation(p.x, p.y, p.z));
    }
    pillars.castShadow = true;
    scene.add(pillars);

    // station: long silver barrel vault on a base, beside the viaduct
    const stationBearing = 72;
    const station = new THREE.Group();
    const sp = polarToWorld(TRACK_R - 24, stationBearing, 0);
    station.position.set(sp.x, 0, sp.z);
    station.rotation.y = Math.PI / 2 - stationBearing * DEG;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(17.6, 10, 90),
      new THREE.MeshLambertMaterial({ color: 0xcfd1cc }),
    );
    base.position.y = 5;
    const vault = new THREE.Mesh(
      new THREE.CylinderGeometry(9, 9, 92, 20, 1, true),
      new THREE.MeshLambertMaterial({ color: 0xc4c9ce, emissive: 0x3a3d40, side: THREE.DoubleSide }),
    );
    vault.rotation.x = Math.PI / 2;
    vault.position.y = 10;
    station.add(base, vault);
    station.traverse((o) => (o.castShadow = true));
    scene.add(station);

    // metro train: three cars on the near track
    for (let k = 0; k < 3; k++) {
      const p = polarToWorld(TRACK_R + 1.5, 104 + k * 3.7, 13);
      const car = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 3.4, 15),
        new THREE.MeshLambertMaterial({ color: k === 1 ? 0x2a5aa8 : 0xe4e8ec }),
      );
      car.position.set(p.x, p.y, p.z);
      car.rotation.y = Math.PI / 2 - (104 + k * 3.7) * DEG;
      car.castShadow = true;
      scene.add(car);
    }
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

  // low-rise city blocks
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
    if (inSea(deg)) continue;
    const rad = 185 + Math.pow(rand(), 0.8) * 420;
    if (inTrack(deg, rad)) continue;
    const p = polarToWorld(rad, deg, 0);
    if (Math.abs(p.z + 172) < 12 && p.x > -420 && p.x < 280) continue; // Wallajah Road
    const w = 8 + rand() * 18;
    const d = 8 + rand() * 18;
    const h = 5 + rand() * (rad > 330 ? 34 : 15);
    m4.makeScale(w, h, d).setPosition(p.x, h / 2 - 0.3, p.z);
    city.setMatrixAt(n, m4);
    city.setColorAt(n, col.set(palette[Math.floor(rand() * palette.length)]).multiplyScalar(0.8 + rand() * 0.25));
    n++;
  }
  scene.add(city);

  // trees: dense green belt close to the stadium, thinning outward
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
    if (inSea(deg) && rand() < 0.9) continue;
    const rad = 150 + Math.pow(rand(), 1.5) * 260;
    if (inTrack(deg, rad)) continue;
    const p = polarToWorld(rad, deg, 0);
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
