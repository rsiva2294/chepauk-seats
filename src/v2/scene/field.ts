import * as THREE from 'three';

export interface Field {
  ground: THREE.Mesh;
  outfield: THREE.Mesh;
  /** Soft glow around the ground, shown at night. */
  halo: THREE.Mesh;
}

/** Everything inside the boundary wall: turf, pitch, boundary boards, sightscreens, stumps and fielders. */
export function buildField(scene: THREE.Scene): Field {
  const ground = new THREE.Mesh(new THREE.CircleGeometry(520, 64), new THREE.MeshLambertMaterial({ color: 0x0a0e16 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.4;
  scene.add(ground);

  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? '#7f9c3b' : '#76933a';
    ctx.fillRect((i * 1024) / 16, 0, 1024 / 16 + 1, 1024);
  }
  // grass grain: fine speckle plus a few lighter, worn patches so the stripes are not perfectly flat
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = i % 3 ? 'rgba(255,255,255,0.045)' : 'rgba(0,20,0,0.07)';
    ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 3, 1 + Math.random() * 2);
  }
  for (let i = 0; i < 24; i++) {
    const gx = 512 + (Math.random() - 0.5) * 760;
    const gy = 512 + (Math.random() - 0.5) * 760;
    const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, 40 + Math.random() * 60);
    grad.addColorStop(0, 'rgba(190,180,90,0.16)');
    grad.addColorStop(1, 'rgba(190,180,90,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 120, gy - 120, 240, 240);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const outfield = new THREE.Mesh(new THREE.CircleGeometry(70, 96), new THREE.MeshLambertMaterial({ map: tex }));
  outfield.rotation.x = -Math.PI / 2;
  scene.add(outfield);
  outfield.receiveShadow = true;

  const apron = new THREE.Mesh(
    new THREE.RingGeometry(70, 78, 96),
    new THREE.MeshLambertMaterial({ color: 0xa84a40 }), // maroon-red track (match-day photos, drone top-down)
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = 0.01;
  apron.receiveShadow = true;
  scene.add(apron);

  // Slightly oval boundary rope (~70 m square E-W, ~66 m straight N-S, matching broadcast measurements)
  const rope = new THREE.Mesh(
    new THREE.RingGeometry(69.4, 70.1, 128),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
  );
  rope.rotation.x = -Math.PI / 2;
  rope.scale.set(1, 66 / 70, 1);
  rope.position.y = 0.04;
  scene.add(rope);

  // darker square of prepared turf around the pitch, as in the reference model
  const pitchSquare = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 27),
    new THREE.MeshLambertMaterial({ color: 0x5d8a38 }),
  );
  pitchSquare.rotation.x = -Math.PI / 2;
  pitchSquare.position.y = 0.02;
  pitchSquare.receiveShadow = true;
  scene.add(pitchSquare);

  const bc = document.createElement('canvas');
  bc.width = 1024;
  bc.height = 32;
  const bx = bc.getContext('2d')!;
  const boardCols = ['#2b323e', '#2b323e', '#9aa3ad', '#2b323e', '#1D418C', '#2b323e', '#F9CD05', '#2b323e'];
  for (let i = 0; i < 32; i++) {
    bx.fillStyle = boardCols[i % boardCols.length];
    bx.fillRect(i * 32, 0, 32, 32);
    bx.fillStyle = 'rgba(0,0,0,0.25)';
    bx.fillRect(i * 32 + 30, 0, 2, 32);
  }
  const boardTex = new THREE.CanvasTexture(bc);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  const boards = new THREE.Mesh(
    new THREE.CylinderGeometry(70.9, 70.9, 0.75, 160, 1, true),
    new THREE.MeshBasicMaterial({ map: boardTex, side: THREE.DoubleSide }),
  );
  boards.position.y = 0.38;
  scene.add(boards);

  const circle30 = new THREE.Mesh(
    new THREE.RingGeometry(27.2, 27.5, 96),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
  );
  circle30.rotation.x = -Math.PI / 2;
  circle30.position.y = 0.04;
  scene.add(circle30);

  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(3.05, 20.12),
    new THREE.MeshLambertMaterial({ color: 0xc9ae77 }),
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0.03;
  pitch.receiveShadow = true;
  scene.add(pitch);
  // neighbouring practice strips kept muted/grass-toned so only the active match strip stands out
  const stripCols = [0x72844c, 0x6b7c46, 0x6f8049, 0x74854d];
  for (const [i, x] of [-11.6, -5.8, 5.8, 11.6].entries()) {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(3.05, 20.12),
      new THREE.MeshLambertMaterial({ color: stripCols[i] }),
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, 0.03, 0);
    strip.receiveShadow = true;
    scene.add(strip);
  }

  for (const z of [-8.84, 8.84]) {
    const crease = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.07), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    crease.rotation.x = -Math.PI / 2;
    crease.position.set(0, 0.05, z);
    scene.add(crease);
  }

  // charcoal panelled screen wall (dark grey with visible panel joints, not a black void)
  const scv = document.createElement('canvas');
  scv.width = 256;
  scv.height = 64;
  const scg = scv.getContext('2d')!;
  scg.fillStyle = '#4a4f58';
  scg.fillRect(0, 0, 256, 64);
  scg.fillStyle = '#5a606a';
  for (let x = 0; x < 256; x += 32) scg.fillRect(x + 1, 2, 30, 60);
  scg.fillStyle = '#383c44';
  for (let x = 0; x < 256; x += 32) scg.fillRect(x, 0, 2, 64);
  scg.fillRect(0, 31, 256, 2);
  const screenTex = new THREE.CanvasTexture(scv);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  for (const sign of [-1, 1]) {
    // North (G) fits strictly inside ±8.7m of the 18.8m split; South (KMK) sits recessed against the raised podium wall below Row A.
    const isNorth = sign === -1;
    const scrW = isNorth ? 16 : 19;
    const scrH = isNorth ? 7 : 4.4;
    const recW = isNorth ? 17.4 : 19.6;
    const recH = isNorth ? 7.4 : 4.6;
    const zScr = isNorth ? -99.9 : 77.6;
    const zRec = isNorth ? -100.4 : 78.1;
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(scrW, scrH, 0.5),
      isNorth
        ? new THREE.MeshLambertMaterial({ color: 0x14161a })
        : new THREE.MeshLambertMaterial({ map: screenTex, emissive: 0x15171b }),
    );
    screen.position.set(0, scrH / 2, zScr);
    scene.add(screen);
    const recess = new THREE.Mesh(
      new THREE.BoxGeometry(recW, recH, 0.4),
      new THREE.MeshLambertMaterial(isNorth ? { color: 0x1c1f25 } : { color: 0x3a3e46, emissive: 0x101216 }),
    );
    recess.position.set(0, recH / 2, zRec);
    scene.add(recess);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(scrW + 0.5, 0.4, 0.7),
      new THREE.MeshLambertMaterial({ color: 0x2a2f38 }),
    );
    frame.position.set(0, scrH + 0.2, zScr);
    scene.add(frame);
  }

  const gc = document.createElement('canvas');
  gc.width = gc.height = 256;
  const gx = gc.getContext('2d')!;
  const grad = gx.createRadialGradient(128, 128, 90, 128, 128, 128);
  grad.addColorStop(0, 'rgba(94,234,212,0.12)');
  grad.addColorStop(1, 'rgba(94,234,212,0)');
  gx.fillStyle = grad;
  gx.fillRect(0, 0, 256, 256);
  const gt = new THREE.CanvasTexture(gc);
  gt.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(230, 64),
    new THREE.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false, fog: false }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -0.2;
  scene.add(halo);
  const stumpMat = new THREE.MeshBasicMaterial({ color: 0xf1e3b8 });
  for (const z of [-10.06, 10.06]) {
    for (const dx of [-0.11, 0, 0.11]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6), stumpMat);
      st.position.set(dx, 0.38, z);
      scene.add(st);
    }
  }
  const kitA = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const kitB = new THREE.MeshLambertMaterial({ color: 0xe11d48 });
  const person = new THREE.CapsuleGeometry(0.28, 1.1, 3, 8);
  const spots: [number, number, THREE.MeshLambertMaterial][] = [
    [0, -10.4, kitB],
    [0.6, 10.6, kitB],
    [-1.2, 11.5, kitA],
    [-8, 14, kitA],
    [14, 6, kitA],
    [24, -10, kitA],
    [-20, -18, kitA],
    [34, 24, kitA],
    [-34, 12, kitA],
    [10, -34, kitA],
    [-18, 36, kitA],
    [48, -4, kitA],
    [-46, -8, kitA],
  ];
  for (const [x, z, mat] of spots) {
    const m = new THREE.Mesh(person, mat);
    m.position.set(x, 0.85, z);
    m.castShadow = true;
    scene.add(m);
  }

  return { ground, outfield, halo };
}
