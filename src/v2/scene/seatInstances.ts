import * as THREE from 'three';
import type { Stadium } from '../seats';
import { createLChairGeometries } from './architecture';
import { DEG } from './geometry';

export const MAX_NEAR_CHAIRS = 8500;

/**
 * Draws every seat as one instanced box (12 triangles each), and swaps the nearby ones for detailed L-chairs
 * ("level of detail"). Also owns the two colourings: the heat map and the photo-like seat colours.
 */
export class SeatInstances {
  readonly seatMesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;
  private nearSeatMesh!: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;
  private nearLegMesh!: THREE.InstancedMesh;
  private heatBoxMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  // The grey base colour on the two lit materials keeps strong light from washing the chair colours out.
  private realBoxMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, roughness: 0.65, metalness: 0.05 });
  private heatChairMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  private realChairMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, roughness: 0.62, metalness: 0.06 });
  private legMat = new THREE.MeshStandardMaterial({ color: 0x1e232b, roughness: 0.45, metalness: 0.65 });
  private baseBoxMatrices!: Float32Array;
  private baseChairMatrices!: Float32Array;
  private lastSrgbColors: Float32Array | null = null;
  private activeLodIds: number[] = [];
  private uiColors: Float32Array | null = null;
  private realColors: Float32Array | null = null;
  private useReal = false;

  constructor(scene: THREE.Scene, stadium: Stadium) {
    const seats = stadium.seats;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mesh = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(geo, this.heatBoxMat, seats.length);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    this.baseBoxMatrices = new Float32Array(seats.length * 16);
    this.baseChairMatrices = new Float32Array(seats.length * 16);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color(0x1f2937);
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i];
      const g = stadium.geom.get(s.sectionId)!;
      dummy.position.set(s.x, s.y + 0.2, s.z);
      dummy.rotation.set(0, -s.angleDeg * DEG, 0);
      dummy.scale.set(s.seatWidthM, 0.4, Math.min(0.55, g.depth * 0.72));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      dummy.matrix.toArray(this.baseBoxMatrices, i * 16);
      mesh.setColorAt(i, color);

      dummy.position.set(s.x, s.y, s.z);
      dummy.scale.set(s.seatWidthM, 1, 1);
      dummy.updateMatrix();
      dummy.matrix.toArray(this.baseChairMatrices, i * 16);
    }
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);

    const { seatGeo, legGeo } = createLChairGeometries();
    this.nearSeatMesh = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(
      seatGeo,
      this.heatChairMat,
      MAX_NEAR_CHAIRS,
    );
    this.nearLegMesh = new THREE.InstancedMesh(legGeo, this.legMat, MAX_NEAR_CHAIRS);
    this.nearSeatMesh.frustumCulled = false;
    this.nearLegMesh.frustumCulled = false;
    this.nearSeatMesh.castShadow = true;
    this.nearSeatMesh.receiveShadow = true;
    this.nearLegMesh.castShadow = true;
    this.nearSeatMesh.count = 0;
    this.nearLegMesh.count = 0;
    this.nearSeatMesh.visible = false;
    this.nearLegMesh.visible = false;
    this.nearSeatMesh.setColorAt(0, color);
    scene.add(this.nearSeatMesh, this.nearLegMesh);

    this.seatMesh = mesh;
  }

  get hasLod() {
    return this.activeLodIds.length > 0;
  }

  /** `ui` is the heat map used in the bowl; `real` is the photo-like seat colouring used in seat view. */
  setColors(ui: Float32Array, real: Float32Array) {
    this.uiColors = ui;
    this.realColors = real;
    this.paint();
  }

  setRealism(on: boolean) {
    this.useReal = on;
    this.seatMesh.material = on ? this.realBoxMat : this.heatBoxMat;
    this.nearSeatMesh.material = on ? this.realChairMat : this.heatChairMat;
    this.paint();
  }

  clearLod() {
    if (!this.activeLodIds.length) return;
    const dst = this.seatMesh.instanceMatrix.array as Float32Array;
    for (const id of this.activeLodIds) {
      const off = id * 16;
      for (let k = 0; k < 16; k++) dst[off + k] = this.baseBoxMatrices[off + k];
    }
    this.seatMesh.instanceMatrix.needsUpdate = true;
    this.activeLodIds = [];
    this.nearSeatMesh.count = 0;
    this.nearLegMesh.count = 0;
    this.nearSeatMesh.visible = false;
    this.nearLegMesh.visible = false;
  }

  applyLod(ids: number[]) {
    this.clearLod();
    if (!ids.length) return;
    const n = Math.min(ids.length, MAX_NEAR_CHAIRS);
    const boxArr = this.seatMesh.instanceMatrix.array as Float32Array;
    const seatArr = this.nearSeatMesh.instanceMatrix.array as Float32Array;
    const legArr = this.nearLegMesh.instanceMatrix.array as Float32Array;
    const colArr = this.nearSeatMesh.instanceColor!.array as Float32Array;

    for (let k = 0; k < n; k++) {
      const id = ids[k];
      const srcOff = id * 16;
      const dstOff = k * 16;
      for (let m = 0; m < 16; m++) {
        seatArr[dstOff + m] = this.baseChairMatrices[srcOff + m];
        legArr[dstOff + m] = this.baseChairMatrices[srcOff + m];
        boxArr[srcOff + m] = 0;
      }
      if (this.lastSrgbColors) {
        const cs = id * 3;
        const cd = k * 3;
        colArr[cd] = this.lastSrgbColors[cs];
        colArr[cd + 1] = this.lastSrgbColors[cs + 1];
        colArr[cd + 2] = this.lastSrgbColors[cs + 2];
      }
    }
    this.activeLodIds = ids.slice(0, n);
    this.nearSeatMesh.count = n;
    this.nearLegMesh.count = n;
    this.nearSeatMesh.visible = true;
    this.nearLegMesh.visible = true;
    this.seatMesh.instanceMatrix.needsUpdate = true;
    this.nearSeatMesh.instanceMatrix.needsUpdate = true;
    this.nearLegMesh.instanceMatrix.needsUpdate = true;
    this.nearSeatMesh.instanceColor!.needsUpdate = true;
  }

  private paint() {
    const rgb = this.useReal ? this.realColors : this.uiColors;
    if (!rgb) return;
    if (!this.lastSrgbColors || this.lastSrgbColors.length !== rgb.length) {
      this.lastSrgbColors = new Float32Array(rgb.length);
    }
    const attr = this.seatMesh.instanceColor!;
    const out = attr.array as Float32Array;
    for (let i = 0; i < rgb.length; i++) {
      const v = rgb[i];
      const lin = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      out[i] = lin;
      this.lastSrgbColors[i] = lin;
    }
    attr.needsUpdate = true;
    if (this.activeLodIds.length) {
      const colArr = this.nearSeatMesh.instanceColor!.array as Float32Array;
      for (let k = 0; k < this.activeLodIds.length; k++) {
        const cs = this.activeLodIds[k] * 3;
        const cd = k * 3;
        colArr[cd] = this.lastSrgbColors[cs];
        colArr[cd + 1] = this.lastSrgbColors[cs + 1];
        colArr[cd + 2] = this.lastSrgbColors[cs + 2];
      }
      this.nearSeatMesh.instanceColor!.needsUpdate = true;
    }
  }

  /** Materials that are swapped out are not reachable from the scene graph, so free them here. */
  dispose() {
    for (const m of [this.heatBoxMat, this.realBoxMat, this.heatChairMat, this.realChairMat, this.legMat]) m.dispose();
    for (const mesh of [this.seatMesh, this.nearSeatMesh, this.nearLegMesh]) mesh.dispose();
  }
}
