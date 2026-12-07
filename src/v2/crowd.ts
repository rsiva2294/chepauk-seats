import * as THREE from 'three';
import type { Stadium, V2Seat } from './seats';

/**
 * Decorative spectators seen from behind, as camera-facing cut-out sprites (2 triangles each).
 * They are lit (Lambert), so they follow the sky/sun and read darker at dusk. They carry no data:
 * nothing here knows about availability or prices.
 */

const SHIRTS = [
  '#F9CD05',
  '#F9CD05',
  '#F9CD05',
  '#F9CD05',
  '#F9CD05',
  '#e8b800',
  '#1D418C',
  '#f8fafc',
  '#F15C19',
  '#00ADEF',
  '#F9CD05',
  '#2a2f3a',
];
const HAIR = [
  '#1a1410',
  '#2b1d14',
  '#6b4a2c',
  '#c9c9c9',
  '#1a1410',
  '#3a2a1c',
  '#1a1410',
  '#8a8a8a',
  '#1a1410',
  '#2b1d14',
  '#5a3a22',
  '#1a1410',
];
const SKIN = ['#c68a5a', '#a86b3c', '#d9a066', '#7b4a2a', '#b87b4b', '#e0b080'];
const CAPPED = [false, false, false, true, false, false, true, false, true, false, false, false];
const NUMBERED = [true, true, false, true, true, false, false, false, false, false, true, false];

const W = 80;
const H = 124;
const CAPACITY = 3200;
export const CROWD_MAX = 3000;
export const CROWD_MIN_DIST = 7;
/** Chairs closer than this to the viewer are hidden in seat view: at near-plane distance they only read as giant blocks. */
export const CHAIR_HIDE_DIST = 5.5;

function spriteTexture(v: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const shirt = SHIRTS[v];
  // torso + shoulders
  g.fillStyle = shirt;
  g.beginPath();
  g.moveTo(3, H);
  g.quadraticCurveTo(0, 60, 22, 54);
  g.lineTo(58, 54);
  g.quadraticCurveTo(80, 60, 77, H);
  g.closePath();
  g.fill();
  // fold shading down the back and darker lower edge
  const sh = g.createLinearGradient(0, 54, 0, H);
  sh.addColorStop(0, 'rgba(255,255,255,0.10)');
  sh.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = sh;
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(38, 62, 4, H - 62);
  // jersey number
  if (NUMBERED[v]) {
    g.fillStyle = 'rgba(29,65,140,0.85)';
    g.font = 'bold 30px sans-serif';
    g.textAlign = 'center';
    g.fillText(String(7 + ((v * 11) % 60)), 40, 98);
  }
  // arms on the armrests
  g.fillStyle = SKIN[(v * 3) % SKIN.length];
  g.fillRect(2, 104, 8, 20);
  g.fillRect(70, 104, 8, 20);
  // neck, ears, head
  g.fillStyle = SKIN[(v * 5 + 1) % SKIN.length];
  g.fillRect(33, 40, 14, 18);
  g.beginPath();
  g.ellipse(22, 30, 4, 7, 0, 0, Math.PI * 2);
  g.ellipse(58, 30, 4, 7, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = HAIR[v];
  g.beginPath();
  g.ellipse(40, 28, 19, 24, 0, 0, Math.PI * 2);
  g.fill();
  if (CAPPED[v]) {
    g.fillStyle = v % 2 ? '#F9CD05' : '#1D418C';
    g.beginPath();
    g.ellipse(40, 20, 21, 15, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(19, 21, 42, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Crowd {
  readonly meshes: THREE.InstancedMesh[] = [];
  private hiddenChairs: number[] = [];
  private chairMatrices: Float32Array | null = null;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(0.72, 1.12);
    geo.translate(0, 0.56, 0);
    for (let v = 0; v < SHIRTS.length; v++) {
      const mat = new THREE.MeshLambertMaterial({ map: spriteTexture(v), alphaTest: 0.5, side: THREE.DoubleSide });
      const m = new THREE.InstancedMesh(geo, mat, CAPACITY);
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      m.castShadow = true;
      this.meshes.push(m);
      scene.add(m);
    }
  }

  /** Place spectators around `seat`; hide the chairs right in front of the camera. */
  update(stadium: Stadium, seat: V2Seat, reserved: Set<number>, seatMesh: THREE.InstancedMesh) {
    const near: { s: V2Seat; d: number }[] = [];
    this.restoreChairs(seatMesh);
    const hide: number[] = [];
    for (const s of stadium.seats) {
      const dx = s.x - seat.x;
      const dz = s.z - seat.z;
      if (Math.abs(dx) > 34 || Math.abs(dz) > 34) continue;
      const d = Math.hypot(dx, s.y - seat.y, dz);
      if (d < CHAIR_HIDE_DIST && s !== seat && !reserved.has(s.index)) hide.push(s.index);
      if (!s.occupied || s === seat || reserved.has(s.index)) continue;
      if (d < 34 && d > CROWD_MIN_DIST) near.push({ s, d });
    }
    this.hideChairs(seatMesh, hide);
    near.sort((a, b) => a.d - b.d);

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const counts = new Array(this.meshes.length).fill(0);
    const n = Math.min(near.length, CROWD_MAX);
    for (let i = 0; i < n; i++) {
      const s = near[i].s;
      const v = ((s.index * 2654435761) >>> 0) % this.meshes.length;
      const k = counts[v]++;
      if (k >= CAPACITY) continue;
      dummy.position.set(s.x, s.y + 0.3, s.z);
      dummy.rotation.set(0, Math.atan2(seat.x - s.x, seat.z - s.z), 0);
      const w = Math.min(0.95, Math.max(0.55, s.seatWidthM * 1.7)) / 0.72;
      dummy.scale.set(w, 0.9 + ((s.index * 97) % 17) / 100, 1);
      dummy.updateMatrix();
      this.meshes[v].setMatrixAt(k, dummy.matrix);
      this.meshes[v].setColorAt(k, col.setScalar(0.8 + ((s.index * 31) % 25) / 100));
    }
    this.meshes.forEach((m, v) => {
      m.count = Math.min(counts[v], CAPACITY);
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.visible = true;
    });
  }

  hide(seatMesh: THREE.InstancedMesh) {
    for (const m of this.meshes) m.visible = false;
    this.restoreChairs(seatMesh);
  }

  private hideChairs(seatMesh: THREE.InstancedMesh, ids: number[]) {
    if (!ids.length) return;
    const arr = seatMesh.instanceMatrix.array as Float32Array;
    if (!this.chairMatrices) this.chairMatrices = new Float32Array(arr);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const i of ids) seatMesh.setMatrixAt(i, zero);
    seatMesh.instanceMatrix.needsUpdate = true;
    this.hiddenChairs = ids;
  }

  private restoreChairs(seatMesh: THREE.InstancedMesh) {
    if (!this.hiddenChairs.length || !this.chairMatrices) return;
    const arr = seatMesh.instanceMatrix.array as Float32Array;
    for (const i of this.hiddenChairs) {
      for (let k = 0; k < 16; k++) arr[i * 16 + k] = this.chairMatrices[i * 16 + k];
    }
    seatMesh.instanceMatrix.needsUpdate = true;
    this.hiddenChairs = [];
  }
}
