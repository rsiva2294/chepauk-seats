import * as THREE from 'three';
import { FLOODLIGHT_TOWERS, GIANT_SCOREBOARD } from '../../data/chepaukData';
import { polarToWorld } from '../../engine/stadiumLayout';
import { beamTexture, glowTexture, lampTexture } from './textures';

export interface Floodlights {
  heads: THREE.Mesh[];
  glows: THREE.Sprite[];
  cones: THREE.Mesh[];
}

export function buildFloodlights(scene: THREE.Scene): Floodlights {
  const heads: THREE.Mesh[] = [];
  const glows: THREE.Sprite[] = [];
  const cones: THREE.Mesh[] = [];
  const glowTex = glowTexture();
  for (const t of FLOODLIGHT_TOWERS) {
    const p = polarToWorld(t.radiusM, t.angleDeg, 0);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.4, t.heightM, 10),
      new THREE.MeshLambertMaterial({ color: 0x5b6575 }),
    );
    pole.position.set(p.x, t.heightM / 2, p.z);
    pole.castShadow = true;
    scene.add(pole);
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(11, 16, 2.2),
      new THREE.MeshBasicMaterial({ color: 0xfff4cf, map: lampTexture() }),
    );
    head.position.set(p.x, t.heightM + 3, p.z);
    head.lookAt(0, t.heightM * 0.4, 0);
    scene.add(head);
    heads.push(head);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    glow.scale.set(75, 75, 1);
    (glow.material as THREE.SpriteMaterial).opacity = 0.65;
    glow.position.set(p.x, t.heightM + 3, p.z);
    scene.add(glow);
    glows.push(glow);

    // a faint additive beam from the head down across the field, brightest at the lamps
    const head3 = new THREE.Vector3(p.x, t.heightM + 3, p.z);
    const aim = new THREE.Vector3(-p.x * 0.15, 0, -p.z * 0.15);
    const dir = head3.clone().sub(aim);
    const len = dir.length();
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 34, len, 28, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff1cc,
        transparent: true,
        opacity: 0.045,
        alphaMap: beamTexture(),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    cone.position.copy(head3).add(aim).multiplyScalar(0.5);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    cone.renderOrder = 4;
    cone.visible = false;
    scene.add(cone);
    cones.push(cone);
  }

  return { heads, glows, cones };
}

export function buildScoreboard(scene: THREE.Scene) {
  // Roof-rim LED scoreboard on F Stand: mounted above the inner canopy lip with dark housing instead of slicing mid-roof
  const sb = polarToWorld(95.0, GIANT_SCOREBOARD.angleDeg, 46.2);
  const boardGroup = new THREE.Group();
  boardGroup.position.set(sb.x, sb.y, sb.z);
  boardGroup.lookAt(0, sb.y - 6, 0);
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x1b212b });
  const housing = new THREE.Mesh(new THREE.BoxGeometry(GIANT_SCOREBOARD.widthM + 0.8, 7.8, 0.8), frameMat);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(GIANT_SCOREBOARD.widthM, 7.0),
    new THREE.MeshBasicMaterial({ color: 0x1e3a5f }),
  );
  screen.position.z = 0.42;
  boardGroup.add(housing, screen);
  for (const sx of [-5.5, 5.5]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.8, 0.45), frameMat);
    post.position.set(sx, -4.8, 0);
    boardGroup.add(post);
  }
  scene.add(boardGroup);
}
