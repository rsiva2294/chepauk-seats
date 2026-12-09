import * as THREE from 'three';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { SunVectorInfo } from '../../types/stadium';
import { skyFor } from '../skyPalette';
import type { StadiumArchitecture } from './architecture';
import type { Field } from './field';
import type { Floodlights } from './landmarks';
import type { Sky } from './sky';

export interface AtmosphereTargets {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  bloom: UnrealBloomPass;
  hemi: THREE.HemisphereLight;
  sunLight: THREE.DirectionalLight;
  sky: Sky;
  field: Field;
  seaMat: THREE.MeshLambertMaterial;
  facades: THREE.Mesh[];
  floodlights: Floodlights;
  arch: StadiumArchitecture;
}

/** Apply the sun position to sky, lights, materials and floodlights. */
export function applyAtmosphere(t: AtmosphereTargets, sun: SunVectorInfo) {
  const night = sun.isNight;
  const alt = sun.altitudeDeg;
  const sky = skyFor(alt, sun.azimuthDeg < 180);
  // Bluer than the reference palette while the sun is high, so the white roofs stand out against the sky
  const clear = night ? 0 : Math.min(1, Math.max(0, (alt - 6) / 25));
  const blue = new THREE.Color('#3f86cf');
  const stops = sky.stops.map(
    (c, i) => '#' + new THREE.Color(c).lerp(blue, (i === 1 || i === 2 ? 0.55 : 0.5) * clear).getHexString(),
  ) as typeof sky.stops;
  const bg = new THREE.Color(stops[3]).getHex();
  (t.scene.background as THREE.Color).setHex(bg);
  t.sky.paint(stops);
  const mid = new THREE.Color(sky.stops[1]).lerp(new THREE.Color(sky.stops[2]), 0.5);
  // sun by day, moon by night
  const dir = night ? new THREE.Vector3(0.5, 0.62, -0.6) : new THREE.Vector3(sun.dirX, sun.dirY, sun.dirZ);
  dir.normalize();
  t.sky.sunDisc.position.copy(dir).multiplyScalar(1000);
  t.sky.sunDisc.scale.setScalar(night ? 150 : alt < 12 ? 260 : 200);
  (t.sky.sunDisc.material as THREE.SpriteMaterial).color.set(sky.disc);
  t.sky.sunDisc.visible = night || alt > -2;
  (t.field.ground.material as THREE.MeshLambertMaterial).color.setHex(night ? 0x0a0e16 : 0x8a8873);
  t.field.halo.visible = night;
  t.seaMat.color.set(night ? '#0b2236' : '#1f6a95');
  for (const c of t.sky.clouds) {
    c.visible = !night;
    (c.material as THREE.SpriteMaterial).color.set(stops[2]).lerp(new THREE.Color(0xffffff), 0.7);
  }
  t.arch.setAtmosphere(night);
  (t.field.outfield.material as THREE.MeshLambertMaterial).color.setHex(night ? 0xffffff : 0xf4f2d2);
  for (const f of t.facades) {
    const m = f.material as THREE.MeshLambertMaterial;
    m.emissive.setHex(night ? 0xffffff : 0x000000);
    m.emissiveIntensity = 0.75;
  }
  for (const g of t.floodlights.glows) g.visible = night;
  for (const c of t.floodlights.cones) c.visible = night;
  // bloom: around the floodlights at night only, since by day it smears the white roofs
  t.bloom.strength = night ? 0.45 : 0;
  t.bloom.threshold = night ? 0.92 : 0.95;
  // aerial haze: distant city, sea and trees fade into the horizon colour
  (t.scene.fog as THREE.Fog).color.setHex(bg);
  t.hemi.intensity = night ? 1.05 : 0.88;
  t.hemi.color.copy(mid).lerp(new THREE.Color(0xffffff), night ? 0.55 : 0.4);
  t.hemi.groundColor.setHex(night ? 0x10141d : 0x2b2f2a);
  t.sunLight.castShadow = !night;
  t.sunLight.intensity = night ? 0.55 : 0.72 + 0.65 * Math.min(1, Math.max(0, (alt - 4) / 30));
  t.sunLight.color
    .set(night ? '#dbe8ff' : sky.disc)
    .lerp(new THREE.Color(sky.stops[3]), alt < 15 ? (15 - Math.max(alt, 0)) / 30 : 0);
  if (night) t.sunLight.position.set(0, 220, 40);
  else t.sunLight.position.set(sun.dirX * 220, Math.max(30, sun.dirY * 220), sun.dirZ * 220);
  // golden hour: warmer, lower, more contrasty light
  const golden = night ? 0 : Math.min(1, Math.max(0, (26 - alt) / 20));
  t.renderer.toneMappingExposure = 0.98 + 0.12 * golden;
  t.hemi.intensity -= 0.25 * golden;
  t.sunLight.intensity *= 1 + 0.6 * golden;
  t.sunLight.color.lerp(new THREE.Color('#ff9f55'), 0.8 * golden);
  for (const h of t.floodlights.heads)
    (h.material as THREE.MeshBasicMaterial[])[4].color.setHex(night ? 0xfff4cf : 0x6b7280);
}
