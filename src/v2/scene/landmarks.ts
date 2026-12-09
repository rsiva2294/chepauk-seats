import * as THREE from 'three';
import { FLOODLIGHT_TOWERS } from '../../data/chepaukData';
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
    // Lamps are on the field side only (box face 4, +z, which lookAt turns to the target); the rest is plain steel
    const lamps = new THREE.MeshBasicMaterial({ color: 0xfff4cf, map: lampTexture() });
    const steel = new THREE.MeshLambertMaterial({ color: 0x3d4551 });
    const head = new THREE.Mesh(new THREE.BoxGeometry(11, 16, 2.2), [steel, steel, steel, steel, lamps, steel]);
    // set slightly in front of the pole, so the pole stays behind the lamp face
    head.position.set(p.x * 0.98, t.heightM + 3, p.z * 0.98);
    head.lookAt(0, t.heightM * 0.4, 0);
    head.castShadow = true; // so the shadow across the field reads as a tower, not a stray stick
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

/** Compact mid-height video screens in the NW (H/I) and SW (MCC/K) corner gaps, matching wide-angle & IPL match views. */
export function buildCornerScreens(scene: THREE.Scene) {
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x1b212b });
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x162b46 });
  for (const angleDeg of [225, 315]) {
    const p = polarToWorld(108, angleDeg, 12.5);
    const group = new THREE.Group();
    group.position.set(p.x, p.y, p.z);
    group.lookAt(0, p.y - 2, 0);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(11.6, 5.8, 0.7), frameMat);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 5.0), screenMat);
    screen.position.z = 0.38;
    group.add(housing, screen);
    for (const sx of [-3.6, 3.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 12.5, 0.45), frameMat);
      post.position.set(sx, -6.25, 0);
      group.add(post);
    }
    scene.add(group);
  }
}
